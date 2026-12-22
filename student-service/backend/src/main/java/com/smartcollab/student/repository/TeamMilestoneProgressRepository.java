package com.smartcollab.student.repository;

import com.smartcollab.student.model.TeamMilestoneProgress;
import com.smartcollab.student.model.TeamMilestoneProgressId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TeamMilestoneProgressRepository extends JpaRepository<TeamMilestoneProgress, TeamMilestoneProgressId> {
    List<TeamMilestoneProgress> findByTeamId(UUID teamId);
    List<TeamMilestoneProgress> findByProjectId(UUID projectId);
    void deleteByTeamId(UUID teamId);
}
