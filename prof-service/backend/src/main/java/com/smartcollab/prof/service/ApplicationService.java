package com.smartcollab.prof.service;

import com.smartcollab.prof.dto.ApplicationDecisionRequest;
import com.smartcollab.prof.dto.ApplicationDto;
import com.smartcollab.prof.dto.ApplicationRequest;
import com.smartcollab.prof.dto.MilestoneProgressRequest;
import com.smartcollab.prof.dto.ProjectDto;
import com.smartcollab.prof.dto.MilestoneDto;
import com.smartcollab.prof.model.ApplicationStatus;
import com.smartcollab.prof.model.Project;
import com.smartcollab.prof.model.ProjectApplication;
import com.smartcollab.prof.model.ProjectStatus;
import com.smartcollab.prof.repository.ProjectApplicationRepository;
import com.smartcollab.prof.repository.ProjectRepository;
import com.smartcollab.prof.repository.ProjectVisitRepository;
import com.smartcollab.prof.security.AuthenticatedUser;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

@Service
@Transactional
public class ApplicationService {
    private final ProjectRepository projects;
    private final ProjectApplicationRepository applications;
    private final ProjectVisitRepository projectVisits;
    private final RestTemplate restTemplate = new RestTemplate();
    private final String authServiceUrl;
    private final String studentServiceUrl;

    public ApplicationService(ProjectRepository projects, ProjectApplicationRepository applications, ProjectVisitRepository projectVisits,
                              @Value("${services.auth-service.url:http://localhost:8081}") String authServiceUrl,
                              @Value("${services.student-service.url:http://localhost:8086}") String studentServiceUrl) {
        this.projects = projects;
        this.applications = applications;
        this.projectVisits = projectVisits;
        this.authServiceUrl = authServiceUrl;
        this.studentServiceUrl = studentServiceUrl;
    }

    @Transactional(readOnly = true)
    public List<ApplicationDto> forProject(UUID professorId, UUID projectId) {
        ownedProject(professorId, projectId);
        var visits = visitMap(projectId);
        return applications.findByProjectIdOrderBySubmittedAtAsc(projectId).stream().map(application -> toDto(application, visits)).toList();
    }

    public void removeTeam(UUID professorId, UUID projectId, UUID applicationId, String token) {
        Project project = ownedProject(professorId, projectId);
        ProjectApplication application = applications.findByIdAndProjectProfessorId(applicationId, professorId)
                .filter(item -> item.getProject().getId().equals(projectId))
                .orElseThrow(() -> missing("Groupe introuvable."));
        if (application.getTeamName() != null && !application.getTeamName().isBlank()) {
            HttpHeaders headers = new HttpHeaders();
            headers.setBearerAuth(token);
            String uri = UriComponentsBuilder.fromHttpUrl(studentServiceUrl)
                    .path("/api/v1/students/projects/{projectId}/teams")
                    .queryParam("name", "{teamName}")
                    .encode().buildAndExpand(projectId, application.getTeamName()).toUriString();
            restTemplate.exchange(uri, HttpMethod.DELETE, new HttpEntity<>(headers), Void.class);
        }
        boolean wasApproved = application.getStatus() == ApplicationStatus.APPROVED;
        applications.delete(application);
        if (wasApproved && applications.countByProjectIdAndStatus(projectId, ApplicationStatus.APPROVED) == 0
                && project.getStatus() == ProjectStatus.ASSIGNED) {
            project.setStatus(ProjectStatus.PUBLISHED);
            projects.save(project);
        }
    }

    @Transactional(readOnly = true)
    public List<ApplicationDto> mine(UUID studentId) {
        var mine = applications.findAll().stream()
                .filter(application -> application.getApplicantId().equals(studentId) || application.getMemberIds().contains(studentId))
                .sorted(java.util.Comparator.comparing(ProjectApplication::getSubmittedAt).reversed()).toList();
        var projectIds = mine.stream().map(application -> application.getProject().getId()).distinct().toList();
        var visits = projectIds.isEmpty() ? List.<com.smartcollab.prof.model.ProjectVisit>of() : projectVisits.findByProjectIdIn(projectIds);
        var visitMaps = visits.stream().collect(java.util.stream.Collectors.groupingBy(com.smartcollab.prof.model.ProjectVisit::getProjectId,
                java.util.stream.Collectors.toMap(com.smartcollab.prof.model.ProjectVisit::getStudentId, com.smartcollab.prof.model.ProjectVisit::getLastVisitedAt, (a, b) -> a)));
        return mine.stream().map(application -> toDto(application, visitMaps.getOrDefault(application.getProject().getId(), Map.of()))).toList();
    }

    public ApplicationDto updateMilestone(UUID studentId, UUID applicationId, MilestoneProgressRequest request) {
        ProjectApplication application = applications.findById(applicationId).orElseThrow(() -> missing("Candidature introuvable."));
        if (!application.getMemberIds().contains(studentId)) throw missing("Candidature introuvable.");
        if (application.getStatus() != ApplicationStatus.APPROVED) throw bad("L’avancement est disponible après approbation de la candidature.");
        if (request == null || request.milestoneId() == null) throw bad("Jalon invalide.");
        if (application.getProject().getMilestones().stream().noneMatch(m -> m.getId().equals(request.milestoneId()))) throw bad("Ce jalon n’existe plus dans le projet.");
        String status = request.status() == null ? "" : request.status().trim().toUpperCase();
        if (!List.of("NOT_STARTED", "IN_PROGRESS", "COMPLETED").contains(status)) throw bad("État de jalon invalide.");
        var progress = application.getMilestoneProgress();
        if ("NOT_STARTED".equals(status)) progress.remove(request.milestoneId());
        else progress.put(request.milestoneId(), status);
        application.setMilestoneProgress(progress);
        ProjectApplication saved = applications.save(application);
        refreshProjectStatus(application.getProject());
        return toDto(saved);
    }

    private void refreshProjectStatus(Project project) {
        if (project.getStatus() != ProjectStatus.ASSIGNED && project.getStatus() != ProjectStatus.COMPLETED) return;
        var milestones = project.getMilestones();
        if (milestones.isEmpty()) return;
        var approved = applications.findByProjectIdOrderBySubmittedAtAsc(project.getId()).stream()
                .filter(application -> application.getStatus() == ApplicationStatus.APPROVED).toList();
        boolean complete = !approved.isEmpty() && approved.stream().allMatch(application -> milestones.stream()
                .allMatch(milestone -> "COMPLETED".equals(application.getMilestoneProgress().get(milestone.getId()))));
        project.setStatus(complete ? ProjectStatus.COMPLETED : ProjectStatus.ASSIGNED);
        projects.save(project);
    }

    public ApplicationDto apply(AuthenticatedUser student, UUID projectId, ApplicationRequest request, String token) {
        Project project = projects.findById(projectId).orElseThrow(() -> missing("Projet introuvable."));
        if (!ProjectStatus.PUBLISHED.equals(project.getStatus())) throw bad("Ce sujet n'accepte pas de candidatures.");
        if (project.getSubmissionDeadline() != null && project.getSubmissionDeadline().isBefore(LocalDateTime.now())) throw bad("La date limite de candidature est dépassée.");
        if (applications.existsByProjectIdAndApplicantId(projectId, student.userId())) throw bad("Vous avez déjà candidaté à ce sujet.");

        List<UUID> memberIds = request == null || request.memberIds() == null ? new ArrayList<>() : new ArrayList<>(request.memberIds());
        if (!memberIds.contains(student.userId())) memberIds.add(0, student.userId());
        if (new HashSet<>(memberIds).size() != memberIds.size()) throw bad("Un membre ne peut être ajouté qu'une fois.");
        if (memberIds.size() < project.getMinTeamSize() || memberIds.size() > project.getMaxTeamSize()) throw bad("Le nombre de membres doit respecter la taille demandée par le projet.");
        boolean teamProject = project.getMinTeamSize() > 1 || project.getMaxTeamSize() > 1;
        String teamName = request == null ? null : request.teamName();
        if (teamProject && (teamName == null || teamName.isBlank())) throw bad("Donnez un nom à votre équipe.");
        if (teamName != null && teamName.length() > 120) throw bad("Le nom de l'équipe est trop long.");
        verifyStudents(memberIds, token);

        ProjectApplication application = new ProjectApplication();
        application.setProject(project);
        application.setApplicantId(student.userId());
        application.setApplicantEmail(student.email());
        application.setApplicantName(student.displayName());
        application.setTeamName(teamName == null ? null : teamName.trim());
        application.setMemberIds(memberIds);
        return toDto(applications.save(application));
    }

    public ApplicationDto decide(UUID professorId, UUID applicationId, ApplicationDecisionRequest request) {
        ProjectApplication application = applications.findByIdAndProjectProfessorId(applicationId, professorId)
                .orElseThrow(() -> missing("Candidature introuvable."));
        if (application.getStatus() != ApplicationStatus.PENDING) throw bad("Cette candidature a déjà reçu une décision.");
        ApplicationStatus decision;
        try { decision = ApplicationStatus.valueOf(request.status().trim().toUpperCase()); }
        catch (Exception ex) { throw bad("La décision doit être APPROVED ou REJECTED."); }
        if (decision == ApplicationStatus.PENDING) throw bad("La décision doit être APPROVED ou REJECTED.");
        if (request.note() != null && request.note().length() > 2000) throw bad("Le commentaire est trop long.");
        if (decision == ApplicationStatus.APPROVED) {
            if (application.getProject().getStatus() != ProjectStatus.PUBLISHED) throw bad("Ce projet n'accepte plus d'approbation.");
            application.getProject().setStatus(ProjectStatus.ASSIGNED);
            applications.findByProjectIdOrderBySubmittedAtAsc(application.getProject().getId()).stream()
                    .filter(other -> other.getStatus() == ApplicationStatus.PENDING && !other.getId().equals(applicationId))
                    .forEach(other -> { other.setStatus(ApplicationStatus.REJECTED); other.setDecisionNote("Le projet a été attribué à une autre candidature."); });
        }
        application.setStatus(decision);
        application.setDecisionNote(request.note() == null ? null : request.note().trim());
        return toDto(applications.save(application));
    }

    private Project ownedProject(UUID professorId, UUID projectId) {
        return projects.findByIdAndProfessorId(projectId, professorId).orElseThrow(() -> missing("Projet introuvable."));
    }

    private void verifyStudents(List<UUID> ids, String token) {
        for (UUID id : ids) {
            try {
                HttpHeaders headers = new HttpHeaders();
                headers.setBearerAuth(token);
                Map<?, ?> user = restTemplate.exchange(authServiceUrl + "/api/v1/users/" + id, HttpMethod.GET,
                        new HttpEntity<>(headers), Map.class).getBody();
                if (user == null || !"STUDENT".equals(user.get("role"))) throw bad("Tous les membres doivent avoir un compte étudiant.");
            } catch (ResponseStatusException ex) { throw ex; }
            catch (Exception ex) { throw bad("Impossible de vérifier les membres de cette équipe. Réessayez dans quelques instants."); }
        }
    }

    private ApplicationDto toDto(ProjectApplication a) {
        return toDto(a, visitMap(a.getProject().getId()));
    }

    private Map<UUID, java.time.OffsetDateTime> visitMap(UUID projectId) {
        return projectVisits.findByProjectId(projectId).stream().collect(java.util.stream.Collectors.toMap(
                com.smartcollab.prof.model.ProjectVisit::getStudentId, com.smartcollab.prof.model.ProjectVisit::getLastVisitedAt, (a, b) -> a));
    }

    private ApplicationDto toDto(ProjectApplication a, Map<UUID, java.time.OffsetDateTime> visits) {
        return new ApplicationDto(a.getId(), a.getProject().getId(), a.getProject().getTitle(), a.getApplicantId(),
                a.getApplicantName(), a.getApplicantEmail(), a.getTeamName(), a.getMemberIds(), a.getStatus(), a.getDecisionNote(), a.getSubmittedAt(),
                projectDto(a.getProject()), a.getMilestoneProgress(),
                a.getMemberIds().stream().filter(visits::containsKey).collect(java.util.stream.Collectors.toMap(id -> id, visits::get)));
    }

    private ProjectDto projectDto(Project p) {
        return new ProjectDto(p.getId(), p.getTitle(), p.getDescription(), p.getProfessorId(), p.getStatus(),
                p.getMinTeamSize(), p.getMaxTeamSize(), p.getAcademicYear(), p.getSubmissionDeadline(), p.getCreatedAt(), p.getUpdatedAt(),
                p.getRequirements().stream().map(r -> new com.smartcollab.prof.dto.RequirementDto(r.getSkillId())).toList(),
                p.getMilestones().stream().sorted(java.util.Comparator.comparingInt(com.smartcollab.prof.model.ProjectMilestone::getPosition))
                        .map(m -> new MilestoneDto(m.getId(), m.getTitle(), m.getPosition())).toList(), p.getDescriptionPdfName(),
                java.util.List.copyOf(p.getTasks()),
                p.getTargetNiveau(), p.getTargetFiliere(), p.getTargetGroupe());
    }
    private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
    private ResponseStatusException missing(String message) { return new ResponseStatusException(HttpStatus.NOT_FOUND, message); }
}
