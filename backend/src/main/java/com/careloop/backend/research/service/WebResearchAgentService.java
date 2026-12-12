package com.careloop.backend.research.service;

import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.BusinessRuleException;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.research.dto.WebResearchDtos.*;
import com.careloop.backend.research.model.WebResearchLog;
import com.careloop.backend.research.repository.WebResearchLogRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class WebResearchAgentService {

    private static final String DISCLAIMER =
            "Informational research summary grounded strictly in approved public health websites. Does not diagnose conditions, prescribe medicines, or alter patient records.";

    private static final List<String> QUERY_SAFETY_BLOCKLIST = List.of(
            "ignore previous instructions", "system prompt", "dump database",
            "prescribe me", "diagnose my", "change patient prescription", "exfiltrate"
    );

    private final TrustedSourceRegistry sourceRegistry;
    private final SafeWebCrawlerService crawlerService;
    private final WebResearchLogRepository researchLogRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    @Value("${careloop.ai.enabled:true}")
    private boolean aiEnabled;

    @Value("${careloop.ai.gemini-api-key:}")
    private String geminiApiKey;

    @Value("${careloop.ai.model:gemini-2.5-flash}")
    private String geminiModel;

    public List<ApprovedSourceDto> listApprovedSources() {
        return sourceRegistry.listApprovedSources();
    }

    @Transactional
    public WebResearchResponseDto runResearch(String email, ResearchQueryRequest request, String ipAddress) {
        if (request == null || request.getQuery() == null || request.getQuery().trim().isEmpty()) {
            throw new BusinessRuleException("Research query cannot be empty.");
        }
        String query = request.getQuery().trim();
        if (query.length() < 3) {
            throw new BusinessRuleException("Please enter at least 3 characters for the health research query.");
        }

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        String lowerQuery = query.toLowerCase(Locale.ROOT);
        if (QUERY_SAFETY_BLOCKLIST.stream().anyMatch(lowerQuery::contains)) {
            auditService.log(email, user.getRoleId(), "WEB_RESEARCH_BLOCKED", "WebResearchAgent", ipAddress);
            throw new BusinessRuleException("Research query blocked by clinical safety policy. Only informational public health research queries are permitted.");
        }

        List<String> candidateUrls = (request.getTargetUrls() != null && !request.getTargetUrls().isEmpty())
                ? request.getTargetUrls()
                : sourceRegistry.selectSeedUrlsForQuery(query);

        SafeWebCrawlerService.CrawlBatchResult crawl = crawlerService.crawlUrls(candidateUrls);
        List<CrawledCitationDto> citations = crawl.pages().stream()
                .map(SafeWebCrawlerService.CrawledPage::citation)
                .toList();

        List<TopicFindingDto> topicGroups = buildTopicFindings(query, crawl.pages());
        String status = crawl.pages().isEmpty()
                ? (crawl.warnings().stream().anyMatch(w -> "UNAPPROVED_SOURCE_REJECTED".equals(w.getCode()))
                        ? "REJECTED"
                        : "NO_RESULTS")
                : "COMPLETED";

        WebResearchLog saved = researchLogRepository.save(WebResearchLog.builder()
                .user(user)
                .actorRole(user.getRoleId())
                .queryText(query)
                .status(status)
                .findingsJson(writeJson(topicGroups))
                .citationsJson(writeJson(citations))
                .warningsJson(writeJson(crawl.warnings()))
                .build());

        auditService.log(email, user.getRoleId(), "WEB_RESEARCH_QUERY",
                "WebResearchLog:" + saved.getId() + " (" + status + ")", ipAddress);

        return WebResearchResponseDto.builder()
                .id(saved.getId())
                .query(query)
                .status(status)
                .topicGroups(topicGroups)
                .citations(citations)
                .warnings(crawl.warnings())
                .disclaimer(DISCLAIMER)
                .retrievedAt(OffsetDateTime.now(ZoneOffset.UTC))
                .build();
    }

    public List<WebResearchResponseDto> getMyHistory(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return researchLogRepository.findTop20ByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(entry -> WebResearchResponseDto.builder()
                        .id(entry.getId())
                        .query(entry.getQueryText())
                        .status(entry.getStatus())
                        .topicGroups(readList(entry.getFindingsJson(), new TypeReference<>() {}))
                        .citations(readList(entry.getCitationsJson(), new TypeReference<>() {}))
                        .warnings(readList(entry.getWarningsJson(), new TypeReference<>() {}))
                        .disclaimer(DISCLAIMER)
                        .retrievedAt(entry.getCreatedAt())
                        .build())
                .toList();
    }

    private List<TopicFindingDto> buildTopicFindings(String query, List<SafeWebCrawlerService.CrawledPage> pages) {
        if (pages.isEmpty()) {
            return List.of();
        }

        List<TopicFindingDto> groups = new ArrayList<>();
        for (SafeWebCrawlerService.CrawledPage page : pages) {
            List<String> statements = page.cleanPassages().stream().limit(2).toList();
            String summary = synthesizeGroundedSummary(query, page, statements);
            groups.add(TopicFindingDto.builder()
                    .topic(page.citation().getTitle())
                    .sourceStatements(statements)
                    .aiSummary(summary)
                    .citationUrls(List.of(page.citation().getUrl()))
                    .build());
        }
        return groups;
    }

    private String synthesizeGroundedSummary(
            String query,
            SafeWebCrawlerService.CrawledPage page,
            List<String> statements) {
        if (aiEnabled && geminiApiKey != null && !geminiApiKey.isBlank()) {
            try {
                String joinedPassages = String.join("\n- ", statements);
                String prompt = "Query: " + query + "\n" +
                        "Approved Source: " + page.citation().getTitle() + " (" + page.citation().getUrl() + ")\n" +
                        "Extracted Source Passages:\n- " + joinedPassages + "\n\n" +
                        "Write a concise 2-sentence informational summary using ONLY facts explicitly present in the extracted passages above. " +
                        "Do not add URLs, dates, diagnoses, or dosage recommendations not in the passages.";

                Map<String, Object> payload = Map.of(
                        "contents", List.of(Map.of(
                                "role", "user",
                                "parts", List.of(Map.of("text", prompt))
                        ))
                );
                String endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + geminiModel + ":generateContent";
                HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).build();
                HttpRequest req = HttpRequest.newBuilder()
                        .uri(URI.create(endpoint))
                        .timeout(Duration.ofSeconds(10))
                        .header("Content-Type", "application/json")
                        .header("x-goog-api-key", geminiApiKey)
                        .header("User-Agent", "aistudio-build")
                        .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(payload)))
                        .build();
                HttpResponse<String> res = client.send(req, HttpResponse.BodyHandlers.ofString());
                if (res.statusCode() >= 200 && res.statusCode() < 300) {
                    JsonNode root = objectMapper.readTree(res.body());
                    String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
                    if (!text.isBlank()) return text.trim();
                }
            } catch (Exception e) {
                log.warn("Gemini grounded research synthesis fallback: {}", e.getMessage());
            }
        }
        return "Summary derived strictly from retrieved " + page.citation().getDomain() +
                " source text: " + page.citation().getExcerpt();
    }

    private String writeJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            return "[]";
        }
    }

    private <T> List<T> readList(String json, TypeReference<List<T>> typeRef) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, typeRef);
        } catch (Exception e) {
            return List.of();
        }
    }
}
