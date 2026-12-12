package com.careloop.backend.research.model;

import com.careloop.backend.user.model.User;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "web_research_logs")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WebResearchLog {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "actor_role", nullable = false)
    private String actorRole;

    @Column(name = "query_text", nullable = false)
    private String queryText;

    @Column(nullable = false)
    private String status;

    @Column(name = "findings_json")
    private String findingsJson;

    @Column(name = "citations_json")
    private String citationsJson;

    @Column(name = "warnings_json")
    private String warningsJson;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private OffsetDateTime createdAt;
}
