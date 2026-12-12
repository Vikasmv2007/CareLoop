package com.careloop.backend.research.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class WebResearchDtos {

    private WebResearchDtos() {}

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ResearchQueryRequest {
        private String query;
        private List<String> targetUrls;
        private String language;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ApprovedSourceDto {
        private String id;
        private String organization;
        private String domain;
        private String seedUrl;
        private String category;
        private String description;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CrawledCitationDto {
        private String url;
        private String domain;
        private String title;
        private String publishedDate;
        private boolean missingPublicationDate;
        private boolean staleSource;
        private String retrievedAt;
        private String excerpt;
        private String contentHash;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TopicFindingDto {
        private String topic;
        private List<String> sourceStatements;
        private String aiSummary;
        private List<String> citationUrls;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ResearchWarningDto {
        private String code;
        private String message;
        private String url;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class WebResearchResponseDto {
        private UUID id;
        private String query;
        private String status;
        private List<TopicFindingDto> topicGroups;
        private List<CrawledCitationDto> citations;
        private List<ResearchWarningDto> warnings;
        private String disclaimer;
        private OffsetDateTime retrievedAt;
    }
}
