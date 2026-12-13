package com.smartcollab.student.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Dernière fois qu'un étudiant a ouvert la carte d'un module (professeur + module).
 * user_id / professor_id = ids des comptes dans auth_db (clés logiques, pas de FK entre bases).
 */
@Entity
@Table(name = "module_visits",
        uniqueConstraints = @UniqueConstraint(name = "uk_module_visit", columnNames = {"user_id", "professor_id", "module"}))
public class ModuleVisit {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", length = 36)
    private UUID id;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "user_id", nullable = false, length = 36)
    private UUID userId;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "professor_id", nullable = false, length = 36)
    private UUID professorId;

    @Column(name = "module", nullable = false, length = 200)
    private String module;

    @Column(name = "last_visited_at", nullable = false)
    private OffsetDateTime lastVisitedAt;

    public ModuleVisit() {
    }

    public ModuleVisit(UUID userId, UUID professorId, String module) {
        this.userId = userId;
        this.professorId = professorId;
        this.module = module;
        this.lastVisitedAt = OffsetDateTime.now();
    }

    public void touch() {
        this.lastVisitedAt = OffsetDateTime.now();
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public UUID getProfessorId() { return professorId; }
    public String getModule() { return module; }
    public OffsetDateTime getLastVisitedAt() { return lastVisitedAt; }
}
