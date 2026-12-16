package com.smartcollab.prof.repository;

import com.smartcollab.prof.model.ProjectVisit;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProjectVisitRepository extends JpaRepository<ProjectVisit, UUID> {
    Optional<ProjectVisit> findByProjectIdAndStudentId(UUID projectId, UUID studentId);
    List<ProjectVisit> findByProjectIdIn(Collection<UUID> projectIds);
    List<ProjectVisit> findByProjectId(UUID projectId);
    void deleteByProjectId(UUID projectId);
    void deleteByProjectIdIn(Collection<UUID> projectIds);
}
