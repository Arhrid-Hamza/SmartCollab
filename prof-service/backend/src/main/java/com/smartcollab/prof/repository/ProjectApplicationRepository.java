package com.smartcollab.prof.repository;

import com.smartcollab.prof.model.ProjectApplication;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProjectApplicationRepository extends JpaRepository<ProjectApplication, UUID> {
    List<ProjectApplication> findByProjectIdOrderBySubmittedAtAsc(UUID projectId);
    List<ProjectApplication> findByApplicantIdOrderBySubmittedAtDesc(UUID applicantId);
    Optional<ProjectApplication> findByProjectIdAndApplicantId(UUID projectId, UUID applicantId);
    Optional<ProjectApplication> findByIdAndProjectProfessorId(UUID id, UUID professorId);
    boolean existsByProjectIdAndApplicantId(UUID projectId, UUID applicantId);
    long countByProjectIdAndStatus(UUID projectId, com.smartcollab.prof.model.ApplicationStatus status);
}
