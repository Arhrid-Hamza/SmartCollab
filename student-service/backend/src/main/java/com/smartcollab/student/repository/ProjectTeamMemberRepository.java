package com.smartcollab.student.repository;

import com.smartcollab.student.model.ProjectTeamMember;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface ProjectTeamMemberRepository extends JpaRepository<ProjectTeamMember, UUID> {
    List<ProjectTeamMember> findByProjectId(UUID projectId);
    List<ProjectTeamMember> findByProjectIdAndUserIdIn(UUID projectId, Collection<UUID> userIds);
    List<ProjectTeamMember> findByTeamId(UUID teamId);
    List<ProjectTeamMember> findByUserId(UUID userId);
    void deleteByTeamId(UUID teamId);
}
