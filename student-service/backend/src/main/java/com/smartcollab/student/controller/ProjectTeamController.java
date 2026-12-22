package com.smartcollab.student.controller;

import com.smartcollab.student.dto.GithubLinkDto;
import com.smartcollab.student.dto.MilestoneProgressRequest;
import com.smartcollab.student.dto.MiniStatusRequest;
import com.smartcollab.student.dto.MiniTasksRequest;
import com.smartcollab.student.dto.MyTasksDto;
import com.smartcollab.student.dto.ProjectActivityDto;
import com.smartcollab.student.dto.ProjectTeamDto;
import com.smartcollab.student.dto.TaskStatusRequest;
import com.smartcollab.student.dto.MiniTaskEditRequest;
import com.smartcollab.student.dto.ProjectTeamRequest;
import com.smartcollab.student.dto.TeamSetupRequest;
import com.smartcollab.student.dto.TeamTaskDto;
import com.smartcollab.student.security.AuthenticatedUser;
import com.smartcollab.student.service.ProjectTeamService;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.RequestParam;

/** Groupes d'un projet : liste, création par un étudiant, suppression par le leader. */
@RestController
@RequestMapping("/api/v1/students/projects/{projectId}/teams")
public class ProjectTeamController {

    private final ProjectTeamService service;

    public ProjectTeamController(ProjectTeamService service) {
        this.service = service;
    }

    /** Met à jour l'étape d'une équipe active pour le suivi par le professeur propriétaire. */
    @PatchMapping("/{teamId}/milestones")
    @PreAuthorize("hasAnyRole('PROFESSOR', 'STUDENT')")
    public ProjectTeamDto updateMilestone(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                          @AuthenticationPrincipal AuthenticatedUser me,
                                          Authentication authentication,
                                          @RequestBody MilestoneProgressRequest request) {
        return service.updateMilestone(projectId, teamId, me, request, (String) authentication.getCredentials());
    }

    /** Étudiant : groupes du projet. Professeur propriétaire du projet : mêmes groupes + campus, année, groupe de classe et nom du projet. */
    @GetMapping
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public List<ProjectTeamDto> list(@PathVariable UUID projectId,
                                     @AuthenticationPrincipal AuthenticatedUser me,
                                     Authentication authentication) {
        if ("PROFESSOR".equals(me.role())) {
            return service.listForProfessor(projectId, (String) authentication.getCredentials());
        }
        return service.list(projectId);
    }

    @PostMapping
    @PreAuthorize("hasRole('STUDENT')")
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectTeamDto create(@PathVariable UUID projectId,
                                 @AuthenticationPrincipal AuthenticatedUser me,
                                 Authentication authentication,
                                 @RequestBody ProjectTeamRequest request) {
        return service.create(projectId, me.userId(), request, (String) authentication.getCredentials());
    }

    /** Vérifie un lien GitHub (format strict + dépôt public) sans l'enregistrer : sert à activer le bouton « Next ». */
    @PostMapping("/github/check")
    @PreAuthorize("hasRole('STUDENT')")
    public GithubLinkDto checkGithub(@PathVariable UUID projectId, @RequestParam(required = false) UUID teamId,
                                     @RequestBody GithubLinkDto body) {
        return new GithubLinkDto(service.checkGithub(body == null ? null : body.url(), teamId));
    }

    /** Enregistre le lien GitHub du groupe (leader uniquement, revalidé côté serveur). */
    @PutMapping("/{teamId}/github")
    @PreAuthorize("hasRole('STUDENT')")
    public ProjectTeamDto saveGithub(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                     @AuthenticationPrincipal AuthenticatedUser me,
                                     @RequestBody GithubLinkDto body) {
        return service.saveGithub(projectId, teamId, me.userId(), body == null ? null : body.url());
    }

    /** « Terminer » : enregistre le lien GitHub et la répartition des tâches (leader uniquement, tout est revalidé côté serveur). */
    @PutMapping("/{teamId}/setup")
    @PreAuthorize("hasRole('STUDENT')")
    public ProjectTeamDto saveSetup(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                    @AuthenticationPrincipal AuthenticatedUser me,
                                    Authentication authentication,
                                    @RequestBody TeamSetupRequest body) {
        return service.saveSetup(projectId, teamId, me.userId(), body, (String) authentication.getCredentials());
    }

    /** Tâches de chaque membre du groupe (visibles par les membres du groupe). */
    @GetMapping("/{teamId}/tasks")
    @PreAuthorize("hasRole('STUDENT')")
    public List<TeamTaskDto> tasks(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                   @AuthenticationPrincipal AuthenticatedUser me) {
        return service.tasksOf(projectId, teamId, me.userId());
    }

    /** Mes tâches avec mes mini-tâches (done = true : l'étape mini-tâches est déjà faite, on affiche directement la liste). */
    @GetMapping("/{teamId}/tasks/me")
    @PreAuthorize("hasRole('STUDENT')")
    public MyTasksDto myTasks(@PathVariable UUID projectId, @PathVariable UUID teamId,
                              @AuthenticationPrincipal AuthenticatedUser me) {
        return service.myTasks(projectId, teamId, me.userId());
    }

    /** Enregistre mes mini-tâches (4 maximum par tâche) en base de données. */
    @PutMapping("/{teamId}/tasks/me/mini-tasks")
    @PreAuthorize("hasRole('STUDENT')")
    public MyTasksDto saveMiniTasks(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                    @AuthenticationPrincipal AuthenticatedUser me,
                                    @RequestBody MiniTasksRequest body) {
        return service.saveMiniTasks(projectId, teamId, me.userId(), body);
    }

    /** Change le statut d'une de mes mini-tâches (pas encore / en cours / fini). Une mini-tâche finie ne peut plus être modifiée. */
    @PutMapping("/{teamId}/tasks/me/mini-tasks/{miniId}/status")
    @PreAuthorize("hasRole('STUDENT')")
    public MyTasksDto.Mini updateMiniStatus(@PathVariable UUID projectId, @PathVariable UUID teamId, @PathVariable Long miniId,
                                            @AuthenticationPrincipal AuthenticatedUser me,
                                            @RequestBody MiniStatusRequest body) {
        return service.updateMiniStatus(projectId, teamId, me.userId(), miniId, body == null ? null : body.status());
    }

    /** Ajouter / renommer / supprimer une de mes mini-tâches. */
    @PostMapping("/{teamId}/tasks/me/mini-tasks")
    @PreAuthorize("hasRole('STUDENT')")
    public MyTasksDto addMiniTask(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                  @AuthenticationPrincipal AuthenticatedUser me, @RequestBody MiniTaskEditRequest body) {
        return service.addMiniTask(projectId, teamId, me.userId(), body.task(), body.title());
    }

    @PutMapping("/{teamId}/tasks/me/mini-tasks/{miniId}")
    @PreAuthorize("hasRole('STUDENT')")
    public MyTasksDto renameMiniTask(@PathVariable UUID projectId, @PathVariable UUID teamId, @PathVariable Long miniId,
                                     @AuthenticationPrincipal AuthenticatedUser me, @RequestBody MiniTaskEditRequest body) {
        return service.renameMiniTask(projectId, teamId, me.userId(), miniId, body.title());
    }

    @DeleteMapping("/{teamId}/tasks/me/mini-tasks/{miniId}")
    @PreAuthorize("hasRole('STUDENT')")
    public MyTasksDto deleteMiniTask(@PathVariable UUID projectId, @PathVariable UUID teamId, @PathVariable Long miniId,
                                     @AuthenticationPrincipal AuthenticatedUser me) {
        return service.deleteMiniTask(projectId, teamId, me.userId(), miniId);
    }

    /** Statut d'une de mes tâches sans mini-tâche. */
    @PutMapping("/{teamId}/tasks/me/status")
    @PreAuthorize("hasRole('STUDENT')")
    public MyTasksDto updateTaskStatus(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                       @AuthenticationPrincipal AuthenticatedUser me,
                                       @RequestBody TaskStatusRequest body) {
        return service.updateTaskStatus(projectId, teamId, me.userId(), body.title(), body.status());
    }

    /** Avancement du groupe et activité de ses membres. */
    @GetMapping("/{teamId}/activity")
    @PreAuthorize("hasRole('STUDENT')")
    public ProjectActivityDto activity(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                       @AuthenticationPrincipal AuthenticatedUser me) {
        return service.activity(projectId, teamId, me.userId());
    }

    @DeleteMapping("/{teamId}")
    @PreAuthorize("hasRole('STUDENT')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID projectId, @PathVariable UUID teamId,
                       @AuthenticationPrincipal AuthenticatedUser me) {
        service.delete(projectId, teamId, me.userId());
    }

    @DeleteMapping
    @PreAuthorize("hasRole('PROFESSOR')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteByProfessor(@PathVariable UUID projectId,
                                  @AuthenticationPrincipal AuthenticatedUser professor,
                                  Authentication authentication,
                                  @RequestParam String name) {
        service.deleteByProfessor(projectId, name, professor.userId(), (String) authentication.getCredentials());
    }
}
