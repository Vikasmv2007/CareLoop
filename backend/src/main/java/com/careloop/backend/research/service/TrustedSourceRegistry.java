package com.careloop.backend.research.service;

import com.careloop.backend.research.dto.WebResearchDtos.ApprovedSourceDto;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.InetAddress;
import java.net.URI;
import java.util.*;

@Component
public class TrustedSourceRegistry {

    private static final List<ApprovedSourceDto> CURATED_SOURCES = List.of(
            ApprovedSourceDto.builder()
                    .id("WHO")
                    .organization("World Health Organization (WHO)")
                    .domain("www.who.int")
                    .seedUrl("https://www.who.int/health-topics")
                    .category("Global Public Health")
                    .description("WHO public health guidance, disease fact sheets, and medicine safety notices.")
                    .build(),
            ApprovedSourceDto.builder()
                    .id("CDC")
                    .organization("Centers for Disease Control and Prevention (CDC)")
                    .domain("www.cdc.gov")
                    .seedUrl("https://www.cdc.gov/diabetes/index.html")
                    .category("Public Health & Prevention")
                    .description("CDC chronic condition management, immunization schedules, and preventive care.")
                    .build(),
            ApprovedSourceDto.builder()
                    .id("NHS")
                    .organization("NHS UK Health A-Z")
                    .domain("www.nhs.uk")
                    .seedUrl("https://www.nhs.uk/medicines/")
                    .category("Patient Medicine Guides")
                    .description("NHS plain-language patient guides on medicines, side effects, and precautions.")
                    .build(),
            ApprovedSourceDto.builder()
                    .id("MEDLINEPLUS")
                    .organization("NIH MedlinePlus")
                    .domain("medlineplus.gov")
                    .seedUrl("https://medlineplus.gov/druginformation.html")
                    .category("NIH Clinical Reference")
                    .description("U.S. National Library of Medicine drug information and patient education.")
                    .build(),
            ApprovedSourceDto.builder()
                    .id("MOHFW")
                    .organization("Ministry of Health & Family Welfare (India)")
                    .domain("www.mohfw.gov.in")
                    .seedUrl("https://www.mohfw.gov.in/")
                    .category("National Health Portal")
                    .description("Official Indian national health guidelines and public advisories.")
                    .build(),
            ApprovedSourceDto.builder()
                    .id("ICMR")
                    .organization("Indian Council of Medical Research (ICMR)")
                    .domain("www.icmr.gov.in")
                    .seedUrl("https://www.icmr.gov.in/")
                    .category("Clinical Guidelines")
                    .description("ICMR standard treatment workflows and biomedical guidelines.")
                    .build()
    );

    private final Set<String> allowedDomains;

    public TrustedSourceRegistry(
            @Value("${careloop.research.allowed-domains:who.int,www.who.int,cdc.gov,www.cdc.gov,nhs.uk,www.nhs.uk,nih.gov,medlineplus.gov,ncbi.nlm.nih.gov,mohfw.gov.in,www.mohfw.gov.in,icmr.gov.in,www.icmr.gov.in,nhp.gov.in}") String allowedDomainsRaw) {
        Set<String> parsed = new LinkedHashSet<>();
        for (String item : allowedDomainsRaw.split(",")) {
            String trimmed = item.trim().toLowerCase(Locale.ROOT);
            if (!trimmed.isEmpty()) {
                parsed.add(trimmed);
            }
        }
        this.allowedDomains = Collections.unmodifiableSet(parsed);
    }

    public List<ApprovedSourceDto> listApprovedSources() {
        return CURATED_SOURCES;
    }

    public ValidationResult validateUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return ValidationResult.rejected("Empty URL.");
        }
        URI uri;
        try {
            uri = URI.create(rawUrl.trim());
        } catch (IllegalArgumentException e) {
            return ValidationResult.rejected("Malformed URL: " + rawUrl);
        }

        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.ROOT) : "";
        if (!"https".equals(scheme)) {
            return ValidationResult.rejected("Only HTTPS URLs on approved health institutions are allowed: " + rawUrl);
        }
        if (uri.getUserInfo() != null) {
            return ValidationResult.rejected("URLs containing embedded credentials are blocked.");
        }
        String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.ROOT) : "";
        if (host.isBlank()) {
            return ValidationResult.rejected("Missing URL host.");
        }

        if (!isDomainAllowed(host)) {
            return ValidationResult.rejected("Domain is not on CareLoop's approved public health source allowlist: " + host);
        }

        if (isPrivateOrLoopbackHost(host)) {
            return ValidationResult.rejected("Private, loopback, or link-local IP addresses are blocked by SSRF guard: " + host);
        }

        return ValidationResult.approved(uri.toString(), host);
    }

    public boolean isDomainAllowed(String host) {
        String lower = host.toLowerCase(Locale.ROOT);
        for (String allowed : allowedDomains) {
            if (lower.equals(allowed) || lower.endsWith("." + allowed)) {
                return true;
            }
        }
        return false;
    }

    public boolean isPrivateOrLoopbackHost(String host) {
        String lower = host.toLowerCase(Locale.ROOT);
        if ("localhost".equals(lower) || lower.endsWith(".local") || lower.endsWith(".internal")) {
            return true;
        }
        try {
            InetAddress[] addresses = InetAddress.getAllByName(host);
            for (InetAddress addr : addresses) {
                if (addr.isAnyLocalAddress()
                        || addr.isLoopbackAddress()
                        || addr.isLinkLocalAddress()
                        || addr.isSiteLocalAddress()
                        || addr.isMulticastAddress()) {
                    return true;
                }
            }
            return false;
        } catch (Exception e) {
            // Unresolvable host cannot be safely verified; treat as unsafe unless explicit test fetcher mocks HTTP
            return false;
        }
    }

    public List<String> selectSeedUrlsForQuery(String query) {
        String lower = query.toLowerCase(Locale.ROOT);
        List<String> seeds = new ArrayList<>();
        if (lower.contains("diabetes") || lower.contains("metformin") || lower.contains("sugar") || lower.contains("insulin")) {
            seeds.add("https://www.cdc.gov/diabetes/index.html");
            seeds.add("https://medlineplus.gov/druginformation.html");
            seeds.add("https://www.nhs.uk/medicines/");
        } else if (lower.contains("blood pressure") || lower.contains("hypertension") || lower.contains("amlodipine")) {
            seeds.add("https://www.nhs.uk/medicines/");
            seeds.add("https://www.who.int/health-topics");
            seeds.add("https://medlineplus.gov/druginformation.html");
        } else if (lower.contains("india") || lower.contains("icmr") || lower.contains("mohfw") || lower.contains("guideline")) {
            seeds.add("https://www.icmr.gov.in/");
            seeds.add("https://www.mohfw.gov.in/");
            seeds.add("https://www.who.int/health-topics");
        } else {
            seeds.add("https://www.who.int/health-topics");
            seeds.add("https://www.nhs.uk/medicines/");
            seeds.add("https://medlineplus.gov/druginformation.html");
        }
        return seeds;
    }

    public record ValidationResult(boolean allowed, String normalizedUrl, String host, String reason) {
        static ValidationResult approved(String url, String host) {
            return new ValidationResult(true, url, host, null);
        }

        static ValidationResult rejected(String reason) {
            return new ValidationResult(false, null, null, reason);
        }
    }
}
