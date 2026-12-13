package com.smartcollab.prof.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "module_materials", indexes = @Index(name = "idx_material_prof_module", columnList = "professor_id,module_name"))
public class ModuleMaterial {
    @Id @GeneratedValue(strategy = GenerationType.UUID) @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(length = 36) private UUID id;
    @JdbcTypeCode(SqlTypes.VARCHAR) @Column(name = "professor_id", nullable = false, length = 36)
    private UUID professorId;
    @Column(name = "module_name", nullable = false, length = 120) private String moduleName;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 12) private MaterialKind kind;
    @Column(nullable = false, length = 200) private String title;
    @Column(columnDefinition = "TEXT") private String description;
    @Column(name = "pdf_name", length = 255) private String pdfName;
    @Lob @Column(name = "pdf_content", columnDefinition = "LONGBLOB") private byte[] pdfContent;
    @Column(name = "created_at", nullable = false, updatable = false) private OffsetDateTime createdAt;
    @PrePersist protected void created() { createdAt = OffsetDateTime.now(); }
    public UUID getId() { return id; }
    public UUID getProfessorId() { return professorId; }
    public void setProfessorId(UUID id) { professorId = id; }
    public String getModuleName() { return moduleName; }
    public void setModuleName(String name) { moduleName = name; }
    public MaterialKind getKind() { return kind; }
    public void setKind(MaterialKind kind) { this.kind = kind; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getPdfName() { return pdfName; }
    public void setPdfName(String name) { pdfName = name; }
    public byte[] getPdfContent() { return pdfContent; }
    public void setPdfContent(byte[] content) { pdfContent = content; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
}
