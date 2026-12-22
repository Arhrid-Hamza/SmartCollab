package com.smartcollab.student.repository;

import com.smartcollab.student.model.TeamMiniTask;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TeamMiniTaskRepository extends JpaRepository<TeamMiniTask, Long> {
    List<TeamMiniTask> findByTeamIdAndUserIdOrderByPositionAsc(UUID teamId, UUID userId);
    List<TeamMiniTask> findByTeamIdOrderByPositionAsc(UUID teamId);
    void deleteByTeamIdAndUserId(UUID teamId, UUID userId);
    void deleteByTeamId(UUID teamId);
}
