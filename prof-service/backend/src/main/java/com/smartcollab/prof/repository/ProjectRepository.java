package com.smartcollab.prof.repository;

import com.smartcollab.prof.model.Project;
import com.smartcollab.prof.model.ProjectStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProjectRepository extends JpaRepository<Project, UUID> {
    List<Project> findByProfessorIdOrderByCreatedAtDesc(UUID professorId);
    List<Project> findByStatusOrderByCreatedAtDesc(ProjectStatus status);
    List<Project> findByStatusInOrderByCreatedAtDesc(List<ProjectStatus> statuses);
    Optional<Project> findByIdAndProfessorId(UUID id, UUID professorId);
    void deleteByProfessorId(UUID professorId);
}
