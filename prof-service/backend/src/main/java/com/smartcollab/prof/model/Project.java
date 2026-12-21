package com.smartcollab.prof.model;

import jakarta.persistence.*;
import org.hibernate.annotations.Check;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.ArrayList;
import java.util.List;

/** Table projects de prof_db. professor_id = id du compte dans auth_db (clé logique, pas de FK entre bases). */
@Entity
@Table(name = "projects", indexes = @Index(name = "idx_projects_professor", columnList = "professor_id"))
@Check(constraints = "min_team_size > 0 AND max_team_size >= min_team_size")
public class Project {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", length = 36)
    private UUID id;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "description_pdf_name", length = 255)
    private String descriptionPdfName;

    @Lob
    @Column(name = "description_pdf", columnDefinition = "LONGBLOB")
    private byte[] descriptionPdf;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "professor_id", nullable = false, length = 36)
    private UUID professorId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ProjectStatus status = ProjectStatus.DRAFT;

    @Column(name = "min_team_size", nullable = false)
    private int minTeamSize;

    @Column(name = "max_team_size", nullable = false)
    private int maxTeamSize;

    @Column(name = "academic_year", length = 20)
    private String academicYear;

    /** Public cible optionnel pour faciliter le filtrage du tableau de bord professeur (ex. 5ème année / DSIO / 5DSIO G2). */
    @Column(name = "target_niveau", length = 80)
    private String targetNiveau;

    @Column(name = "target_filiere", length = 120)
    private String targetFiliere;

    @Column(name = "target_groupe", length = 80)
    private String targetGroupe;

    @Column(name = "submission_deadline")
    private LocalDateTime submissionDeadline;

    @OneToMany(mappedBy = "project", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<ProjectRequirement> requirements = new ArrayList<>();

    @OneToMany(mappedBy = "project", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position ASC")
    private List<ProjectMilestone> milestones = new ArrayList<>();

    /** Tâches / domaines du projet (Frontend, Backend, DevOps, Architecture… ou libellés libres), dans l'ordre choisi par le professeur. */
    @ElementCollection
    @CollectionTable(name = "project_tasks", joinColumns = @JoinColumn(name = "project_id"))
    @OrderColumn(name = "position")
    @Column(name = "title", nullable = false, length = 80)
    private List<String> tasks = new ArrayList<>();

    @OneToMany(mappedBy = "project", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<ProjectApplication> applications = new ArrayList<>();

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = OffsetDateTime.now();
        this.updatedAt = this.createdAt;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = OffsetDateTime.now();
    }

    public UUID getId() { return id; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getDescriptionPdfName() { return descriptionPdfName; }
    public void setDescriptionPdfName(String name) { descriptionPdfName = name; }
    public byte[] getDescriptionPdf() { return descriptionPdf; }
    public void setDescriptionPdf(byte[] content) { descriptionPdf = content; }
    public UUID getProfessorId() { return professorId; }
    public void setProfessorId(UUID professorId) { this.professorId = professorId; }
    public ProjectStatus getStatus() { return status; }
    public void setStatus(ProjectStatus status) { this.status = status; }
    public int getMinTeamSize() { return minTeamSize; }
    public void setMinTeamSize(int minTeamSize) { this.minTeamSize = minTeamSize; }
    public int getMaxTeamSize() { return maxTeamSize; }
    public void setMaxTeamSize(int maxTeamSize) { this.maxTeamSize = maxTeamSize; }
    public String getAcademicYear() { return academicYear; }
    public void setAcademicYear(String academicYear) { this.academicYear = academicYear; }
    public String getTargetNiveau() { return targetNiveau; }
    public void setTargetNiveau(String targetNiveau) { this.targetNiveau = targetNiveau; }
    public String getTargetFiliere() { return targetFiliere; }
    public void setTargetFiliere(String targetFiliere) { this.targetFiliere = targetFiliere; }
    public String getTargetGroupe() { return targetGroupe; }
    public void setTargetGroupe(String targetGroupe) { this.targetGroupe = targetGroupe; }
    public LocalDateTime getSubmissionDeadline() { return submissionDeadline; }
    public void setSubmissionDeadline(LocalDateTime submissionDeadline) { this.submissionDeadline = submissionDeadline; }
    public List<ProjectRequirement> getRequirements() { return requirements; }
    public void replaceRequirements(List<ProjectRequirement> next) {
        java.util.Map<UUID, ProjectRequirement> existing = new java.util.HashMap<>();
        requirements.forEach(requirement -> existing.put(requirement.getSkillId(), requirement));
        List<ProjectRequirement> replacement = new ArrayList<>();
        if (next != null) for (ProjectRequirement incoming : next) {
            ProjectRequirement requirement = existing.get(incoming.getSkillId());
            if (requirement == null) requirement = incoming;
            else {
                requirement.setMinimumLevel(incoming.getMinimumLevel());
                requirement.setWeight(incoming.getWeight());
                requirement.setMandatory(incoming.isMandatory());
            }
            requirement.setProject(this);
            replacement.add(requirement);
        }
        requirements.clear();
        requirements.addAll(replacement);
    }
    public List<String> getTasks() { return tasks; }
    public void replaceTasks(List<String> next) {
        tasks.clear();
        if (next != null) tasks.addAll(next);
    }
    public List<ProjectMilestone> getMilestones() { return milestones; }
    public void replaceMilestones(List<ProjectMilestone> next) {
        java.util.Map<UUID, ProjectMilestone> existing = new java.util.HashMap<>();
        milestones.forEach(milestone -> existing.put(milestone.getId(), milestone));
        List<ProjectMilestone> replacement = new ArrayList<>();
        if (next != null) for (ProjectMilestone incoming : next) {
            ProjectMilestone milestone = existing.get(incoming.getId());
            if (milestone == null) milestone = incoming;
            else { milestone.setTitle(incoming.getTitle()); milestone.setPosition(incoming.getPosition()); }
            milestone.setProject(this);
            replacement.add(milestone);
        }
        milestones.clear();
        milestones.addAll(replacement);
    }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}
