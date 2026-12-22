package com.smartcollab.student.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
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

    /** Infos de classe du groupe (copiées du compte du créateur) et nom du projet choisi : visibles par le professeur. */
    @Column(name = "campus", length = 60)
    private String campus;

    @Column(name = "niveau", length = 80)
    private String niveau;

    @Column(name = "groupe", length = 80)
    private String groupe;

    @Column(name = "project_title", length = 255)
    private String projectTitle;

    /** Nom et prénom du leader (copiés du compte au moment de la création du groupe). */
    @Column(name = "leader_first_name", length = 100)
    private String leaderFirstName;

    @Column(name = "leader_last_name", length = 100)
    private String leaderLastName;

    /** Lien du dépôt GitHub du groupe (https://github.com/owner/repo), validé : format strict + dépôt public. */
    @Column(name = "github_url", length = 255)
    private String githubUrl;

    /** Statuts des étapes du projet, sous la forme milestone UUID=STATUS séparée par des virgules. */
    @Column(name = "milestone_progress", columnDefinition = "TEXT")
    private String milestoneProgress;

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
    public String getCampus() { return campus; }
    public String getNiveau() { return niveau; }
    public String getGroupe() { return groupe; }
    public String getProjectTitle() { return projectTitle; }
    public void setClassInfo(String campus, String niveau, String groupe) {
        this.campus = campus;
        this.niveau = niveau;
        this.groupe = groupe;
    }
    public void setProjectTitle(String projectTitle) { this.projectTitle = projectTitle; }
    public String getGithubUrl() { return githubUrl; }
    public void setGithubUrl(String githubUrl) { this.githubUrl = githubUrl; }
    public Map<UUID, String> getMilestoneProgress() {
        Map<UUID, String> result = new LinkedHashMap<>();
        if (milestoneProgress == null || milestoneProgress.isBlank()) return result;
        for (String item : milestoneProgress.split(",")) {
            String[] pair = item.split("=", 2);
            if (pair.length != 2) continue;
            try { result.put(UUID.fromString(pair[0]), pair[1]); }
            catch (IllegalArgumentException ignored) { /* Ignore malformed legacy values. */ }
        }
        return result;
    }
    public void setMilestoneProgress(Map<UUID, String> progress) {
        milestoneProgress = progress == null ? "" : progress.entrySet().stream()
                .map(entry -> entry.getKey() + "=" + entry.getValue())
                .collect(java.util.stream.Collectors.joining(","));
    }
    public String getLeaderFirstName() { return leaderFirstName; }
    public String getLeaderLastName() { return leaderLastName; }
    public void setLeaderName(String firstName, String lastName) {
        this.leaderFirstName = firstName;
        this.leaderLastName = lastName;
    }
}
