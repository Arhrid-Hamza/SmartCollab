package com.smartcollab.prof.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "project_requirements", uniqueConstraints = @UniqueConstraint(name = "uk_project_requirement_skill", columnNames = {"project_id", "skill_id"}))
public class ProjectRequirement {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", length = 36)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "skill_id", nullable = false, length = 36)
    private UUID skillId;

    @Column(name = "minimum_level", nullable = false)
    private int minimumLevel;

    @Column(nullable = false, precision = 4, scale = 2)
    private BigDecimal weight;

    @Column(name = "is_mandatory", nullable = false)
    private boolean mandatory;

    public UUID getId() { return id; }
    public Project getProject() { return project; }
    public void setProject(Project project) { this.project = project; }
    public UUID getSkillId() { return skillId; }
    public void setSkillId(UUID skillId) { this.skillId = skillId; }
    public int getMinimumLevel() { return minimumLevel; }
    public void setMinimumLevel(int minimumLevel) { this.minimumLevel = minimumLevel; }
    public BigDecimal getWeight() { return weight; }
    public void setWeight(BigDecimal weight) { this.weight = weight; }
    public boolean isMandatory() { return mandatory; }
    public void setMandatory(boolean mandatory) { this.mandatory = mandatory; }
}
