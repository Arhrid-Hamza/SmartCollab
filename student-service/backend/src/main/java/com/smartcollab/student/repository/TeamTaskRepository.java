package com.smartcollab.student.repository;

import com.smartcollab.student.model.TeamTask;
import com.smartcollab.student.model.TeamTaskId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TeamTaskRepository extends JpaRepository<TeamTask, TeamTaskId> {
    List<TeamTask> findByTeamIdOrderByPositionAsc(UUID teamId);
    List<TeamTask> findByTeamIdAndUserIdOrderByPositionAsc(UUID teamId, UUID userId);
    void deleteByTeamId(UUID teamId);
}
