package com.smartcollab.prof.service;

import com.smartcollab.prof.dto.ProjectDto;
import com.smartcollab.prof.dto.ProjectRequest;
import com.smartcollab.prof.model.Project;
import com.smartcollab.prof.model.ProjectStatus;
import com.smartcollab.prof.model.ProjectRequirement;
import com.smartcollab.prof.repository.ProjectRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;
import java.math.BigDecimal;
import java.util.HashSet;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;

@Service
@Transactional
public class ProjectService {

    private final ProjectRepository projects;

    public ProjectService(ProjectRepository projects) {
        this.projects = projects;
    }

    @Transactional(readOnly = true)
    public List<ProjectDto> mine(UUID professorId) {
        return projects.findByProfessorIdOrderByCreatedAtDesc(professorId).stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public List<ProjectDto> published() {
        return projects.findByStatusOrderByCreatedAtDesc(ProjectStatus.PUBLISHED).stream().map(this::toDto).toList();
    }

    public ProjectDto create(UUID professorId, ProjectRequest r, MultipartFile pdf) {
        Project p = new Project();
        p.setProfessorId(professorId);
        apply(p, r);
        attachPdf(p, pdf);
        return toDto(projects.save(p));
    }

    public ProjectDto update(UUID professorId, UUID id, ProjectRequest r, MultipartFile pdf) {
        Project p = owned(professorId, id);
        apply(p, r);
        attachPdf(p, pdf);
        return toDto(projects.save(p));
    }

    public ProjectDto setStatus(UUID professorId, UUID id, String status) {
        Project p = owned(professorId, id);
        p.setStatus(parseStatus(status));
        return toDto(projects.save(p));
    }

    public void delete(UUID professorId, UUID id) {
        projects.delete(owned(professorId, id));
    }

    @Transactional(readOnly = true)
    public Project descriptionPdf(UUID requesterId, boolean professor, UUID id) {
        Project project = projects.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Projet introuvable."));
        if (professor ? !requesterId.equals(project.getProfessorId()) : project.getStatus() != ProjectStatus.PUBLISHED)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Document introuvable.");
        return project;
    }

    private void attachPdf(Project project, MultipartFile pdf) {
        if (pdf == null || pdf.isEmpty()) return;
        if (pdf.getSize() > 20L * 1024 * 1024) throw bad("Le PDF dépasse la limite de 20 Mo.");
        String name = pdf.getOriginalFilename() == null ? "description.pdf" : pdf.getOriginalFilename();
        if (!name.toLowerCase().endsWith(".pdf") || (pdf.getContentType() != null && !pdf.getContentType().equalsIgnoreCase("application/pdf")))
            throw bad("Seuls les fichiers PDF sont acceptés.");
        try {
            byte[] content = pdf.getBytes();
            if (content.length < 5 || content[0] != '%' || content[1] != 'P' || content[2] != 'D' || content[3] != 'F' || content[4] != '-')
                throw bad("Le fichier fourni n'est pas un PDF valide.");
            project.setDescriptionPdfName(name.replaceAll("[\\\\/\\r\\n]", "_").substring(0, Math.min(name.length(), 255)));
            project.setDescriptionPdf(content);
        } catch (IOException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Impossible de lire le PDF."); }
    }

    /** Appelé quand le compte du professeur est supprimé (admin-service). */
    public void purge(UUID professorId) {
        projects.deleteByProfessorId(professorId);
    }

    // ------------------------------------------------------------------

    private Project owned(UUID professorId, UUID id) {
        // un professeur ne voit / ne modifie que ses propres projets
        return projects.findByIdAndProfessorId(id, professorId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Projet introuvable."));
    }

    private void apply(Project p, ProjectRequest r) {
        String title = r.title() == null ? "" : r.title().trim();
        if (title.isEmpty() || title.length() > 200) {
            throw bad("Le titre est requis (200 caractères maximum).");
        }
        if (r.description() != null && r.description().length() > 10_000) {
            throw bad("La description est trop longue (10 000 caractères maximum).");
        }
        if (r.minTeamSize() == null || r.minTeamSize() <= 0) {
            throw bad("La taille minimale de l'équipe doit être supérieure à 0.");
        }
        if (r.maxTeamSize() == null || r.maxTeamSize() < r.minTeamSize()) {
            throw bad("La taille maximale de l'équipe doit être supérieure ou égale à la taille minimale.");
        }
        String year = r.academicYear() == null ? "" : r.academicYear().trim();
        if (year.isEmpty() || year.length() > 20) {
            throw bad("L'année universitaire est requise (ex. 2026-2027).");
        }
        p.setTitle(title);
        p.setDescription(r.description() == null ? null : r.description().trim());
        p.setMinTeamSize(r.minTeamSize());
        p.setMaxTeamSize(r.maxTeamSize());
        p.setAcademicYear(year);
        p.setSubmissionDeadline(r.submissionDeadline());
        if (r.requirements() != null) {
            if (r.requirements().isEmpty()) throw bad("Ajoutez au moins une compétence requise au projet.");
            if (r.requirements().size() > 30) throw bad("Un projet ne peut pas avoir plus de 30 exigences.");
            var seenSkills = new HashSet<UUID>();
            var requirements = new java.util.ArrayList<ProjectRequirement>();
            for (var request : r.requirements()) {
                if (request.skillId() == null || !seenSkills.add(request.skillId())) throw bad("Chaque compétence ne peut apparaître qu'une fois.");
                if (request.minimumLevel() == null || request.minimumLevel() < 1 || request.minimumLevel() > 5) throw bad("Le niveau requis doit être compris entre 1 et 5.");
                BigDecimal weight = request.weight();
                if (weight == null || weight.compareTo(new BigDecimal("0.10")) < 0 || weight.compareTo(BigDecimal.ONE) > 0) throw bad("Le poids doit être compris entre 0.10 et 1.00.");
                ProjectRequirement requirement = new ProjectRequirement();
                requirement.setSkillId(request.skillId());
                requirement.setMinimumLevel(request.minimumLevel());
                requirement.setWeight(weight);
                requirement.setMandatory(Boolean.TRUE.equals(request.mandatory()));
                requirements.add(requirement);
            }
            p.replaceRequirements(requirements);
        } else if (p.getId() == null) {
            throw bad("Ajoutez au moins une compétence requise au projet.");
        }
        p.setStatus(r.status() == null || r.status().isBlank() ? (p.getStatus() == null ? ProjectStatus.DRAFT : p.getStatus()) : parseStatus(r.status()));
    }

    private ProjectStatus parseStatus(String value) {
        try {
            return ProjectStatus.valueOf(value == null ? "" : value.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw bad("Statut invalide (DRAFT, PUBLISHED, ASSIGNED, COMPLETED ou ARCHIVED).");
        }
    }

    private ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private ProjectDto toDto(Project p) {
        return new ProjectDto(p.getId(), p.getTitle(), p.getDescription(), p.getProfessorId(), p.getStatus(),
                p.getMinTeamSize(), p.getMaxTeamSize(), p.getAcademicYear(), p.getSubmissionDeadline(),
                p.getCreatedAt(), p.getUpdatedAt(), p.getRequirements().stream()
                .map(r -> new com.smartcollab.prof.dto.RequirementDto(r.getSkillId(), r.getMinimumLevel(), r.getWeight(), r.isMandatory()))
                .toList(), p.getDescriptionPdfName());
    }
}
