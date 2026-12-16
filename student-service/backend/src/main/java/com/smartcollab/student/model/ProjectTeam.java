package com.smartcollab.student.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Groupe (binôme / équipe) formé par des étudiants pour UN projet.
 * project_id = id du projet dans prof_db, leader_id / created_by = ids des comptes dans auth_db (clés logiques, pas de FK entre bases).
 * Le nom est unique dans un projet (sans tenir compte des majuscules) mais peut être réutilisé dans un autre projet.
 */
@Entity
@Table(name = "project_teams",
        uniqueConstraints = @UniqueConstraint(name = "uk_project_team_name", columnNames = {"project_id", "name_key"}))
public class ProjectTeam {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", length = 36)
    private UUID id;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "project_id", nullable = false, length = 36)
    private UUID projectId;

    @Column(name = "name", nullable = false, length = 80)
    private String name;

    /** Nom en minuscules : sert à l'unicité par projet. */
    @Column(name = "name_key", nullable = false, length = 80)
    private String nameKey;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "leader_id", nullable = false, length = 36)
    private UUID leaderId;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "created_by", nullable = false, length = 36)
    private UUID createdBy;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    public ProjectTeam() {
    }

    public ProjectTeam(UUID projectId, String name, String nameKey, UUID leaderId, UUID createdBy) {
        this.projectId = projectId;
        this.name = name;
        this.nameKey = nameKey;
        this.leaderId = leaderId;
        this.createdBy = createdBy;
        this.createdAt = OffsetDateTime.now();
    }

    public UUID getId() { return id; }
    public UUID getProjectId() { return projectId; }
    public String getName() { return name; }
    public String getNameKey() { return nameKey; }
    public UUID getLeaderId() { return leaderId; }
    public void setLeaderId(UUID leaderId) { this.leaderId = leaderId; }
    public UUID getCreatedBy() { return createdBy; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
}
