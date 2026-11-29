package com.smartcollab.admin.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.UUID;

/** Journal des actions faites par les administrateurs (base admin_db, propre à admin-service). */
@Entity
@Table(name = "admin_audit_log")
public class AdminAuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", length = 36)
    private UUID id;

    @Column(name = "admin_email", nullable = false, length = 180)
    private String adminEmail;

    @Column(nullable = false, length = 50)
    private String action;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "target_id", length = 36)
    private UUID targetId;

    @Column(name = "target_email", length = 180)
    private String targetEmail;

    @Column(length = 255)
    private String details;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    public AdminAuditLog() {
    }

    public AdminAuditLog(String adminEmail, String action, UUID targetId, String targetEmail, String details) {
        this.adminEmail = adminEmail;
        this.action = action;
        this.targetId = targetId;
        this.targetEmail = targetEmail;
        this.details = details;
    }

    @PrePersist
    protected void onCreate() {
        this.createdAt = OffsetDateTime.now();
    }

    public UUID getId() { return id; }
    public String getAdminEmail() { return adminEmail; }
    public String getAction() { return action; }
    public UUID getTargetId() { return targetId; }
    public String getTargetEmail() { return targetEmail; }
    public String getDetails() { return details; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
}
