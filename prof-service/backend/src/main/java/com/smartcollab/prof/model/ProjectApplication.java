package com.smartcollab.prof.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "project_applications", indexes = @Index(name = "idx_application_project", columnList = "project_id"),
        uniqueConstraints = @UniqueConstraint(name = "uk_project_applicant", columnNames = {"project_id", "applicant_id"}))
public class ProjectApplication {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", length = 36)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "applicant_id", nullable = false, length = 36)
    private UUID applicantId;

    @Column(name = "applicant_email", nullable = false, length = 180)
    private String applicantEmail;

    @Column(name = "applicant_name", nullable = false, length = 200)
    private String applicantName;

    @Column(name = "team_name", length = 120)
    private String teamName;

    @Column(name = "member_ids", nullable = false, columnDefinition = "TEXT")
    private String memberIds;

    @Column(name = "milestone_progress", columnDefinition = "TEXT")
    private String milestoneProgress;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ApplicationStatus status = ApplicationStatus.PENDING;

    @Column(name = "decision_note", length = 2000)
    private String decisionNote;

    @Column(name = "submitted_at", nullable = false, updatable = false)
    private OffsetDateTime submittedAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @PrePersist
    protected void onCreate() { submittedAt = updatedAt = OffsetDateTime.now(); }
    @PreUpdate
    protected void onUpdate() { updatedAt = OffsetDateTime.now(); }

    public UUID getId() { return id; }
    public Project getProject() { return project; }
    public void setProject(Project project) { this.project = project; }
    public UUID getApplicantId() { return applicantId; }
    public void setApplicantId(UUID applicantId) { this.applicantId = applicantId; }
    public String getApplicantEmail() { return applicantEmail; }
    public void setApplicantEmail(String applicantEmail) { this.applicantEmail = applicantEmail; }
    public String getApplicantName() { return applicantName; }
    public void setApplicantName(String applicantName) { this.applicantName = applicantName; }
    public String getTeamName() { return teamName; }
    public void setTeamName(String teamName) { this.teamName = teamName; }
    public List<UUID> getMemberIds() {
        if (memberIds == null || memberIds.isBlank()) return List.of();
        return java.util.Arrays.stream(memberIds.split(",")).map(UUID::fromString).toList();
    }
    public void setMemberIds(List<UUID> memberIds) { this.memberIds = String.join(",", memberIds.stream().map(UUID::toString).toList()); }
    public java.util.Map<UUID, String> getMilestoneProgress() {
        java.util.Map<UUID, String> progress = new java.util.LinkedHashMap<>();
        if (milestoneProgress == null || milestoneProgress.isBlank()) return progress;
        for (String item : milestoneProgress.split(",")) {
            String[] pair = item.split(":", 2);
            if (pair.length == 2) try { progress.put(UUID.fromString(pair[0]), pair[1]); } catch (IllegalArgumentException ignored) { }
        }
        return progress;
    }
    public void setMilestoneProgress(java.util.Map<UUID, String> progress) {
        this.milestoneProgress = progress == null ? "" : progress.entrySet().stream()
                .map(entry -> entry.getKey() + ":" + entry.getValue()).collect(java.util.stream.Collectors.joining(","));
    }
    public ApplicationStatus getStatus() { return status; }
    public void setStatus(ApplicationStatus status) { this.status = status; }
    public String getDecisionNote() { return decisionNote; }
    public void setDecisionNote(String decisionNote) { this.decisionNote = decisionNote; }
    public OffsetDateTime getSubmittedAt() { return submittedAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}
