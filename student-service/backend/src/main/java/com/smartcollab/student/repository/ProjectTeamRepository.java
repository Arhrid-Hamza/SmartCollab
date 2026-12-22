package com.smartcollab.student.repository;

import com.smartcollab.student.model.ProjectTeam;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProjectTeamRepository extends JpaRepository<ProjectTeam, UUID> {
    java.util.Optional<ProjectTeam> findByIdAndProjectId(UUID id, UUID projectId);
    List<ProjectTeam> findByProjectIdOrderByCreatedAtAsc(UUID projectId);
    boolean existsByProjectIdAndNameKey(UUID projectId, String nameKey);
    boolean existsByGithubUrlIgnoreCase(String githubUrl);
    boolean existsByGithubUrlIgnoreCaseAndIdNot(String githubUrl, UUID id);
    java.util.Optional<ProjectTeam> findByProjectIdAndNameKey(UUID projectId, String nameKey);
}
