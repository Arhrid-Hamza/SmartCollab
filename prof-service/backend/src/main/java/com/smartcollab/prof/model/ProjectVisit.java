package com.smartcollab.prof.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "project_visits", uniqueConstraints = @UniqueConstraint(
        name = "uk_project_visit_student", columnNames = {"project_id", "student_id"}))
public class ProjectVisit {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", length = 36)
    private UUID id;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "project_id", nullable = false, length = 36)
    private UUID projectId;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "student_id", nullable = false, length = 36)
    private UUID studentId;

    @Column(name = "last_visited_at", nullable = false)
    private OffsetDateTime lastVisitedAt;

    @PrePersist
    @PreUpdate
    protected void updateTimestamp() { lastVisitedAt = OffsetDateTime.now(); }

    public UUID getProjectId() { return projectId; }
    public void setProjectId(UUID projectId) { this.projectId = projectId; }
    public UUID getStudentId() { return studentId; }
    public void setStudentId(UUID studentId) { this.studentId = studentId; }
    public OffsetDateTime getLastVisitedAt() { return lastVisitedAt; }
    public void touch() { lastVisitedAt = OffsetDateTime.now(); }
}
