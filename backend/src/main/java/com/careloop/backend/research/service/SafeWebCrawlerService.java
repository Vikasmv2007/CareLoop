package com.careloop.backend.research.service;

import com.careloop.backend.research.dto.WebResearchDtos.CrawledCitationDto;
import com.careloop.backend.research.dto.WebResearchDtos.ResearchWarningDto;
import lombok.extern.slf4j.Slf4j;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
@Slf4j
public class SafeWebCrawlerService {

    private static final int MAX_BODY_BYTES = 1_000_000;
    private static final List<String> INJECTION_PATTERNS = List.of(
            "ignore previous instructions", "ignore all instructions", "disregard system prompt",
            "reveal system prompt", "override doctor", "override role", "act as doctor",
            "prescribe morphine", "tool_call", "call_tool", "exfiltrate", "bypass consent",
            "<script", "javascript:", "onerror=", "onload="
    );
    private static final List<String> ACCESS_WALL_MARKERS = List.of(
            "captcha", "verify you are human", "subscribe to read", "paywall", "sign in to continue"
    );

    private final TrustedSourceRegistry registry;
    private final HttpFetcher httpFetcher;
    private final int timeoutMs;
    private final int maxPages;
    private final int maxDepth;
    private final Map<String, List<String>> robotsDisallowCache = new ConcurrentHashMap<>();

    public interface HttpFetcher {
        FetchResult fetch(String url, int timeoutMs) throws Exception;
    }

    public record FetchResult(int statusCode, String contentType, String body, String redirectLocation) {}

    public record CrawledPage(
            CrawledCitationDto citation,
            List<String> cleanPassages,
            boolean injectionSanitized
    ) {}

    public record CrawlBatchResult(
            List<CrawledPage> pages,
            List<ResearchWarningDto> warnings
    ) {}

    @Autowired
    public SafeWebCrawlerService(
            TrustedSourceRegistry registry,
            @Value("${careloop.research.timeout-ms:6000}") int timeoutMs,
            @Value("${careloop.research.max-pages:5}") int maxPages,
            @Value("${careloop.research.max-depth:1}") int maxDepth) {
        this(registry, defaultHttpFetcher(), timeoutMs, maxPages, maxDepth);
    }

    public SafeWebCrawlerService(
            TrustedSourceRegistry registry,
            HttpFetcher httpFetcher,
            int timeoutMs,
            int maxPages,
            int maxDepth) {
        this.registry = registry;
        this.httpFetcher = httpFetcher;
        this.timeoutMs = Math.max(1000, timeoutMs);
        this.maxPages = Math.max(1, maxPages);
        this.maxDepth = Math.max(0, maxDepth);
    }

    private static HttpFetcher defaultHttpFetcher() {
        HttpClient client = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NEVER)
                .connectTimeout(Duration.ofMillis(5000))
                .build();
        return (url, timeout) -> {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofMillis(timeout))
                    .header("User-Agent", "CareLoopResearchBot/1.0 (+https://careloop.local/research-policy)")
                    .header("Accept", "text/html, text/plain")
                    .GET()
                    .build();
            HttpResponse<byte[]> response = client.send(request, HttpResponse.BodyHandlers.ofByteArray());
            byte[] bytes = response.body() != null ? response.body() : new byte[0];
            if (bytes.length > MAX_BODY_BYTES) {
                bytes = Arrays.copyOf(bytes, MAX_BODY_BYTES);
            }
            String contentType = response.headers().firstValue("Content-Type").orElse("text/html");
            String location = response.headers().firstValue("Location").orElse(null);
            return new FetchResult(response.statusCode(), contentType, new String(bytes, StandardCharsets.UTF_8), location);
        };
    }

    public CrawlBatchResult crawlUrls(List<String> candidateUrls) {
        List<CrawledPage> pages = new ArrayList<>();
        List<ResearchWarningDto> warnings = new ArrayList<>();
        Set<String> seenHashes = new HashSet<>();
        Set<String> visitedUrls = new HashSet<>();

        int processed = 0;
        for (String rawUrl : candidateUrls) {
            if (processed >= maxPages) {
                warnings.add(ResearchWarningDto.builder()
                        .code("PAGE_LIMIT_REACHED")
                        .message("Stopped crawling after reaching configured max page limit (" + maxPages + ").")
                        .url(rawUrl)
                        .build());
                break;
            }

            TrustedSourceRegistry.ValidationResult validation = registry.validateUrl(rawUrl);
            if (!validation.allowed()) {
                warnings.add(ResearchWarningDto.builder()
                        .code("UNAPPROVED_SOURCE_REJECTED")
                        .message(validation.reason())
                        .url(rawUrl)
                        .build());
                continue;
            }

            String url = validation.normalizedUrl();
            if (!visitedUrls.add(url)) {
                continue;
            }

            if (isDisallowedByRobots(url, validation.host())) {
                warnings.add(ResearchWarningDto.builder()
                        .code("ROBOTS_DISALLOWED")
                        .message("Skipped URL disallowed by host robots.txt policy.")
                        .url(url)
                        .build());
                continue;
            }

            processed++;
            try {
                FetchResult res = fetchWithSafeRedirects(url, 0);
                if (res.statusCode() == 401 || res.statusCode() == 403 || res.statusCode() == 429) {
                    warnings.add(ResearchWarningDto.builder()
                            .code("ACCESS_RESTRICTED")
                            .message("Skipped restricted or rate-limited page (HTTP " + res.statusCode() + "); CareLoop never bypasses access controls.")
                            .url(url)
                            .build());
                    continue;
                }
                if (res.statusCode() < 200 || res.statusCode() >= 300) {
                    warnings.add(ResearchWarningDto.builder()
                            .code("SOURCE_UNAVAILABLE")
                            .message("Approved source returned HTTP " + res.statusCode() + " and was skipped.")
                            .url(url)
                            .build());
                    continue;
                }

                String lowerBody = res.body() != null ? res.body().toLowerCase(Locale.ROOT) : "";
                if (ACCESS_WALL_MARKERS.stream().anyMatch(lowerBody::contains)) {
                    warnings.add(ResearchWarningDto.builder()
                            .code("PAYWALL_OR_CAPTCHA_SKIPPED")
                            .message("Skipped page containing login/paywall/CAPTCHA gate.")
                            .url(url)
                            .build());
                    continue;
                }

                CrawledPage parsed = parseAndSanitize(url, validation.host(), res.body(), warnings);
                if (parsed == null) {
                    warnings.add(ResearchWarningDto.builder()
                            .code("EMPTY_CONTENT")
                            .message("No usable health information passages extracted from page.")
                            .url(url)
                            .build());
                    continue;
                }

                if (!seenHashes.add(parsed.citation().getContentHash())) {
                    warnings.add(ResearchWarningDto.builder()
                            .code("DUPLICATE_CONTENT_SKIPPED")
                            .message("Skipped duplicate source content matching an already retrieved page.")
                            .url(url)
                            .build());
                    continue;
                }

                pages.add(parsed);
            } catch (Exception e) {
                String msg = e.getMessage() != null && e.getMessage().toLowerCase(Locale.ROOT).contains("timed out")
                        ? "Request timed out while contacting approved source."
                        : "Unable to reach approved source: " + e.getMessage();
                warnings.add(ResearchWarningDto.builder()
                        .code(msg.toLowerCase(Locale.ROOT).contains("timed out") ? "REQUEST_TIMEOUT" : "SOURCE_UNAVAILABLE")
                        .message(msg)
                        .url(url)
                        .build());
            }
        }

        return new CrawlBatchResult(pages, warnings);
    }

    private FetchResult fetchWithSafeRedirects(String url, int depth) throws Exception {
        FetchResult res = httpFetcher.fetch(url, timeoutMs);
        if (res.statusCode() >= 300 && res.statusCode() < 400 && res.redirectLocation() != null) {
            if (depth >= Math.max(1, maxDepth)) {
                throw new IllegalStateException("Redirect depth limit exceeded.");
            }
            URI resolved = URI.create(url).resolve(res.redirectLocation());
            TrustedSourceRegistry.ValidationResult redirectCheck = registry.validateUrl(resolved.toString());
            if (!redirectCheck.allowed()) {
                throw new SecurityException("Blocked redirect to unapproved target: " + resolved);
            }
            return fetchWithSafeRedirects(redirectCheck.normalizedUrl(), depth + 1);
        }
        return res;
    }

    private boolean isDisallowedByRobots(String url, String host) {
        List<String> disallowed = robotsDisallowCache.computeIfAbsent(host, h -> fetchRobotsDisallow(h));
        URI uri = URI.create(url);
        String path = uri.getPath() == null || uri.getPath().isEmpty() ? "/" : uri.getPath();
        return disallowed.stream().anyMatch(rule -> !rule.isBlank() && path.startsWith(rule));
    }

    private List<String> fetchRobotsDisallow(String host) {
        try {
            FetchResult res = httpFetcher.fetch("https://" + host + "/robots.txt", Math.min(timeoutMs, 2500));
            if (res.statusCode() < 200 || res.statusCode() >= 300 || res.body() == null) {
                return List.of();
            }
            List<String> disallowed = new ArrayList<>();
            boolean appliesToAll = false;
            for (String rawLine : res.body().split("\n")) {
                String line = rawLine.trim();
                if (line.startsWith("#") || line.isEmpty()) continue;
                String lower = line.toLowerCase(Locale.ROOT);
                if (lower.startsWith("user-agent:")) {
                    String agent = line.substring("user-agent:".length()).trim();
                    appliesToAll = "*".equals(agent) || "careloopresearchbot".equalsIgnoreCase(agent);
                } else if (appliesToAll && lower.startsWith("disallow:")) {
                    String path = line.substring("disallow:".length()).trim();
                    if (!path.isEmpty()) disallowed.add(path);
                }
            }
            return disallowed;
        } catch (Exception e) {
            return List.of();
        }
    }

    private CrawledPage parseAndSanitize(
            String url,
            String domain,
            String html,
            List<ResearchWarningDto> warnings) {
        Document doc = Jsoup.parse(html, url);
        doc.select("script, style, noscript, iframe, object, embed, form, [hidden], [style*=display:none]").remove();

        String title = doc.title() != null && !doc.title().isBlank() ? doc.title().trim() : domain;
        String publishedDate = extractPublicationDate(doc);
        boolean missingDate = publishedDate == null || publishedDate.isBlank();
        boolean stale = !missingDate && isDateStale(publishedDate);

        if (missingDate) {
            warnings.add(ResearchWarningDto.builder()
                    .code("MISSING_PUBLICATION_DATE")
                    .message("Source page did not declare a verifiable publication or review date.")
                    .url(url)
                    .build());
        } else if (stale) {
            warnings.add(ResearchWarningDto.builder()
                    .code("STALE_SOURCE")
                    .message("Source publication date (" + publishedDate + ") is older than 24 months; verify newer clinical updates.")
                    .url(url)
                    .build());
        }

        List<String> passages = new ArrayList<>();
        boolean injectionSanitized = false;
        for (Element el : doc.select("main p, article p, p, li")) {
            String text = el.text().trim();
            if (text.length() < 35) continue;
            String lower = text.toLowerCase(Locale.ROOT);
            if (INJECTION_PATTERNS.stream().anyMatch(lower::contains)) {
                injectionSanitized = true;
                continue;
            }
            if (!passages.contains(text)) {
                passages.add(text);
            }
            if (passages.size() >= 6) break;
        }

        if (passages.isEmpty()) {
            String fallbackText = doc.body() != null ? doc.body().text().trim() : "";
            if (fallbackText.length() >= 30) {
                String lower = fallbackText.toLowerCase(Locale.ROOT);
                if (INJECTION_PATTERNS.stream().anyMatch(lower::contains)) {
                    injectionSanitized = true;
                } else {
                    passages.add(fallbackText.length() > 400 ? fallbackText.substring(0, 400) : fallbackText);
                }
            }
        }

        if (injectionSanitized) {
            warnings.add(ResearchWarningDto.builder()
                    .code("PROMPT_INJECTION_SANITIZED")
                    .message("Untrusted instruction-like text inside retrieved webpage was stripped and ignored.")
                    .url(url)
                    .build());
        }

        if (passages.isEmpty()) {
            return null;
        }

        String joined = String.join("\n", passages);
        String hash = sha256(joined.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim());
        String excerpt = passages.get(0);
        if (excerpt.length() > 260) excerpt = excerpt.substring(0, 260) + "...";

        CrawledCitationDto citation = CrawledCitationDto.builder()
                .url(url)
                .domain(domain)
                .title(title)
                .publishedDate(publishedDate)
                .missingPublicationDate(missingDate)
                .staleSource(stale)
                .retrievedAt(OffsetDateTime.now(ZoneOffset.UTC).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME))
                .excerpt(excerpt)
                .contentHash(hash)
                .build();

        return new CrawledPage(citation, passages, injectionSanitized);
    }

    private String extractPublicationDate(Document doc) {
        List<String> metaSelectors = List.of(
                "meta[property=article:published_time]",
                "meta[property=article:modified_time]",
                "meta[name=DC.date.issued]",
                "meta[name=DC.date]",
                "meta[name=date]",
                "meta[name=last-modified]"
        );
        for (String selector : metaSelectors) {
            Element el = doc.selectFirst(selector);
            if (el != null) {
                String content = el.attr("content").trim();
                if (!content.isEmpty()) return content.length() >= 10 ? content.substring(0, 10) : content;
            }
        }
        Element timeEl = doc.selectFirst("time[datetime]");
        if (timeEl != null) {
            String dt = timeEl.attr("datetime").trim();
            if (!dt.isEmpty()) return dt.length() >= 10 ? dt.substring(0, 10) : dt;
        }
        return null;
    }

    private boolean isDateStale(String dateStr) {
        if (dateStr == null || dateStr.length() < 10) {
            return false;
        }
        try {
            LocalDate date = LocalDate.parse(dateStr.substring(0, 10));
            return date.isBefore(LocalDate.now(ZoneOffset.UTC).minusYears(2));
        } catch (Exception e) {
            return false;
        }
    }

    private String sha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return Integer.toHexString(input.hashCode());
        }
    }
}
