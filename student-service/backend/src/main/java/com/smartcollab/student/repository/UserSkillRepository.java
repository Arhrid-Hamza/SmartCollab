package com.smartcollab.student.repository;

import com.smartcollab.student.model.UserSkill;
import com.smartcollab.student.model.UserSkillId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface UserSkillRepository extends JpaRepository<UserSkill, UserSkillId> {
    List<UserSkill> findByIdUserId(UUID userId);
    void deleteByIdUserId(UUID userId);
}
