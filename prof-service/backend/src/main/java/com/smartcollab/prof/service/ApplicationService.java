package com.smartcollab.prof.service;

import com.smartcollab.prof.dto.ApplicationDecisionRequest;
import com.smartcollab.prof.dto.ApplicationDto;
import com.smartcollab.prof.dto.ApplicationRequest;
import com.smartcollab.prof.model.ApplicationStatus;
import com.smartcollab.prof.model.Project;
import com.smartcollab.prof.model.ProjectApplication;
import com.smartcollab.prof.model.ProjectStatus;
import com.smartcollab.prof.repository.ProjectApplicationRepository;
import com.smartcollab.prof.repository.ProjectRepository;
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

@Service
@Transactional
public class ApplicationService {
    private final ProjectRepository projects;
    private final ProjectApplicationRepository applications;
    private final RestTemplate restTemplate = new RestTemplate();
    private final String authServiceUrl;

    public ApplicationService(ProjectRepository projects, ProjectApplicationRepository applications,
                              @Value("${services.auth-service.url:http://localhost:8081}") String authServiceUrl) {
        this.projects = projects;
        this.applications = applications;
        this.authServiceUrl = authServiceUrl;
    }

    @Transactional(readOnly = true)
    public List<ApplicationDto> forProject(UUID professorId, UUID projectId) {
        ownedProject(professorId, projectId);
        return applications.findByProjectIdOrderBySubmittedAtAsc(projectId).stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public List<ApplicationDto> mine(UUID studentId) {
        return applications.findByApplicantIdOrderBySubmittedAtDesc(studentId).stream().map(this::toDto).toList();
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
        return new ApplicationDto(a.getId(), a.getProject().getId(), a.getProject().getTitle(), a.getApplicantId(),
                a.getApplicantName(), a.getApplicantEmail(), a.getTeamName(), a.getMemberIds(), a.getStatus(), a.getDecisionNote(), a.getSubmittedAt());
    }
    private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
    private ResponseStatusException missing(String message) { return new ResponseStatusException(HttpStatus.NOT_FOUND, message); }
}
