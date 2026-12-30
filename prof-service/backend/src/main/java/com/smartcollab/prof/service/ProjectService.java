package com.smartcollab.prof.service;

import com.smartcollab.prof.dto.ProjectDto;
import com.smartcollab.prof.dto.ProjectRequest;
import com.smartcollab.prof.dto.TeamProjectProgressRequest;
import com.smartcollab.prof.model.ApplicationStatus;
import com.smartcollab.prof.model.Project;
import com.smartcollab.prof.model.ProjectStatus;
import com.smartcollab.prof.model.ProjectRequirement;
import com.smartcollab.prof.model.ProjectMilestone;
import com.smartcollab.prof.repository.ProjectApplicationRepository;
import com.smartcollab.prof.repository.ProjectRepository;
import com.smartcollab.prof.repository.ProjectVisitRepository;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.web.client.RestTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;
import java.util.HashSet;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;

@Service
@Transactional
public class ProjectService {

    private final ProjectRepository projects;
    private final ProjectVisitRepository visits;
    private final ProjectApplicationRepository applications;
    private final ProjectDataCleaner cleaner;
    private final RestTemplate restTemplate = new RestTemplate();
    @Value("${services.student-service.url:http://localhost:8086}")
    private String studentServiceUrl;
    public ProjectService(ProjectRepository projects, ProjectVisitRepository visits, ProjectApplicationRepository applications, ProjectDataCleaner cleaner) {
        this.cleaner = cleaner;
        this.projects = projects;
        this.visits = visits;
        this.applications = applications;
    }

    @Transactional(readOnly = true)
    public List<ProjectDto> mine(UUID professorId) {
        return projects.findByProfessorIdOrderByCreatedAtDesc(professorId).stream().map(this::toDto).toList();
    }

    /** Reconcile assignment state with live teams so group creation and removal update the project status. */
    @Transactional
    public List<ProjectDto> mine(UUID professorId, String token) {
        if (token != null && !token.isBlank()) {
            List<Project> ownedProjects = projects.findByProfessorIdOrderByCreatedAtDesc(professorId);
            HttpHeaders headers = new HttpHeaders();
            headers.setBearerAuth(token);
            for (Project project : ownedProjects) {
                try {
                    List<?> teams = restTemplate.exchange(studentServiceUrl + "/api/v1/students/projects/{projectId}/teams",
                            HttpMethod.GET, new HttpEntity<>(headers), List.class, project.getId()).getBody();
                    boolean hasAssignment = (teams != null && !teams.isEmpty())
                            || applications.countByProjectIdAndStatus(project.getId(), ApplicationStatus.APPROVED) > 0;
                    ProjectStatus current = project.getStatus();
                    if (current == ProjectStatus.DRAFT || current == ProjectStatus.ARCHIVED) continue;
                    ProjectStatus next = hasAssignment
                            ? (current == ProjectStatus.COMPLETED ? ProjectStatus.COMPLETED : ProjectStatus.ASSIGNED)
                            : ProjectStatus.PUBLISHED;
                    if (current != next) {
                        project.setStatus(next);
                        projects.save(project);
                    }
                } catch (Exception ex) {
                    // Keep the last known status if student-service is temporarily offline.
                }
            }
        }
        return projects.findByProfessorIdOrderByCreatedAtDesc(professorId).stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public List<ProjectDto> published() {
        return projects.findByStatusInOrderByCreatedAtDesc(
                List.of(ProjectStatus.PUBLISHED, ProjectStatus.ASSIGNED, ProjectStatus.COMPLETED))
                .stream().map(this::toDto).toList();
    }

    /** Passe automatiquement le projet à ASSIGNED dès qu'un groupe est créé dessus. */
    public ProjectDto markAssigned(UUID id) {
        Project p = projects.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Projet introuvable."));
        if (p.getStatus() == ProjectStatus.PUBLISHED) {
            p.setStatus(ProjectStatus.ASSIGNED);
            p = projects.save(p);
        }
        return toDto(p);
    }

    /** Repasse le projet à PUBLISHED s'il était ASSIGNED et qu'il n'a plus aucune équipe ni candidature approuvée. */
    public ProjectDto markPublishedIfIdle(UUID professorId, UUID id, String token) {
        Project p = owned(professorId, id);
        if (p.getStatus() == ProjectStatus.ASSIGNED
                && !hasLiveTeams(id, token)
                && applications.countByProjectIdAndStatus(id, ApplicationStatus.APPROVED) == 0) {
            p.setStatus(ProjectStatus.PUBLISHED);
            p = projects.save(p);
        }
        return toDto(p);
    }

    private boolean hasLiveTeams(UUID projectId, String token) {
        if (token == null || token.isBlank()) return false;
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        try {
            List<?> teams = restTemplate.exchange(studentServiceUrl + "/api/v1/students/projects/{projectId}/teams",
                    HttpMethod.GET, new HttpEntity<>(headers), List.class, projectId).getBody();
            return teams != null && !teams.isEmpty();
        } catch (Exception ignored) {
            return true; // Keep the assigned status if student-service cannot confirm that the project is idle.
        }
    }

    /** Derive the project state from the live teams maintained by student-service. */
    public ProjectDto syncTeamProgress(UUID id, TeamProjectProgressRequest request) {
        Project p = projects.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Projet introuvable."));
        if (p.getStatus() == ProjectStatus.DRAFT || p.getStatus() == ProjectStatus.ARCHIVED) return toDto(p);
        int active = request == null ? 0 : Math.max(0, request.activeTeams());
        int completed = request == null ? 0 : Math.max(0, request.completedTeams());
        ProjectStatus next = active == 0 ? ProjectStatus.PUBLISHED
                : completed >= active ? ProjectStatus.COMPLETED : ProjectStatus.ASSIGNED;
        if (p.getStatus() != next) {
            p.setStatus(next);
            p = projects.save(p);
        }
        return toDto(p);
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
        Project project = owned(professorId, id);
        cleaner.deleteRelatedData(id);
        visits.deleteByProjectId(id);
        projects.delete(project);
    }

    public void assertOwned(UUID professorId, UUID id) {
        owned(professorId, id);
    }

    @Transactional(readOnly = true)
    public Project descriptionPdf(UUID requesterId, boolean professor, UUID id) {
        Project project = projects.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Projet introuvable."));
        boolean studentAllowed = project.getStatus() == ProjectStatus.PUBLISHED
                || project.getStatus() == ProjectStatus.ASSIGNED
                || project.getStatus() == ProjectStatus.COMPLETED;
        if (professor ? !requesterId.equals(project.getProfessorId()) : !studentAllowed)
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
        var projectIds = projects.findByProfessorIdOrderByCreatedAtDesc(professorId).stream().map(Project::getId).toList();
        projectIds.forEach(cleaner::deleteRelatedData);
        if (!projectIds.isEmpty()) visits.deleteByProjectIdIn(projectIds);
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
        p.setTargetNiveau(cleanOptional(r.targetNiveau(), 80));
        p.setTargetFiliere(cleanOptional(r.targetFiliere(), 120));
        p.setTargetGroupe(cleanOptional(r.targetGroupe(), 80));
        p.setSubmissionDeadline(r.submissionDeadline());
        if (r.requirements() != null) {
            if (r.requirements().isEmpty()) throw bad("Ajoutez au moins une compétence requise au projet.");
            if (r.requirements().size() > 30) throw bad("Un projet ne peut pas avoir plus de 30 exigences.");
            var seenSkills = new HashSet<UUID>();
            var requirements = new java.util.ArrayList<ProjectRequirement>();
            for (var request : r.requirements()) {
                if (request.skillId() == null || !seenSkills.add(request.skillId())) throw bad("Chaque compétence ne peut apparaître qu'une fois.");
                ProjectRequirement requirement = new ProjectRequirement();
                requirement.setSkillId(request.skillId());
                requirement.setMinimumLevel(1);
                requirement.setWeight(java.math.BigDecimal.ONE);
                requirement.setMandatory(false);
                requirements.add(requirement);
            }
            p.replaceRequirements(requirements);
        } else if (p.getId() == null) {
            throw bad("Ajoutez au moins une compétence requise au projet.");
        }
        if (r.milestones() != null) {
            if (r.milestones().size() > 30) throw bad("Un projet ne peut pas avoir plus de 30 jalons.");
            var seenMilestones = new HashSet<UUID>();
            var milestones = new java.util.ArrayList<ProjectMilestone>();
            int position = 0;
            for (var request : r.milestones()) {
                String milestoneTitle = request.title() == null ? "" : request.title().trim();
                if (milestoneTitle.isEmpty() || milestoneTitle.length() > 160) throw bad("Chaque jalon doit avoir un titre (160 caractères maximum).");
                UUID milestoneId = request.id() == null ? UUID.randomUUID() : request.id();
                if (!seenMilestones.add(milestoneId)) throw bad("Chaque jalon doit avoir un identifiant unique.");
                ProjectMilestone milestone = new ProjectMilestone();
                milestone.setId(milestoneId);
                milestone.setTitle(milestoneTitle);
                milestone.setPosition(position++);
                milestones.add(milestone);
            }
            p.replaceMilestones(milestones);
        } else if (p.getId() == null) {
            p.replaceMilestones(List.of());
        }
        if (r.tasks() != null) {
            // Tâches du projet : 0 à 20 libellés (courts), espaces normalisés, doublons ignorés (sans tenir compte de la casse)
            if (r.tasks().size() > 20) throw bad("Un projet ne peut pas avoir plus de 20 tâches.");
            var unique = new java.util.LinkedHashMap<String, String>();
            for (String raw : r.tasks()) {
                String task = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
                if (task.isEmpty()) continue;
                if (task.length() > 80) throw bad("Chaque tâche doit contenir 80 caractères maximum.");
                unique.putIfAbsent(task.toLowerCase(java.util.Locale.ROOT), task);
            }
            p.replaceTasks(new java.util.ArrayList<>(unique.values()));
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

    private static String cleanOptional(String value, int maxLen) {
        if (value == null) return null;
        String trimmed = value.trim().replaceAll("\\s+", " ");
        if (trimmed.isEmpty()) return null;
        return trimmed.length() > maxLen ? trimmed.substring(0, maxLen) : trimmed;
    }

    private ProjectDto toDto(Project p) {
        return new ProjectDto(p.getId(), p.getTitle(), p.getDescription(), p.getProfessorId(), p.getStatus(),
                p.getMinTeamSize(), p.getMaxTeamSize(), p.getAcademicYear(), p.getSubmissionDeadline(),
                p.getCreatedAt(), p.getUpdatedAt(), p.getRequirements().stream()
                .map(r -> new com.smartcollab.prof.dto.RequirementDto(r.getSkillId()))
                .toList(), p.getMilestones().stream()
                .sorted(java.util.Comparator.comparingInt(ProjectMilestone::getPosition))
                .map(m -> new com.smartcollab.prof.dto.MilestoneDto(m.getId(), m.getTitle(), m.getPosition()))
                .toList(), p.getDescriptionPdfName(), List.copyOf(p.getTasks()),
                p.getTargetNiveau(), p.getTargetFiliere(), p.getTargetGroupe());
    }
}
