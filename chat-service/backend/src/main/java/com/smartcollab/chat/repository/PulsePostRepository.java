package com.smartcollab.chat.repository;

import com.smartcollab.chat.model.PulsePost;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PulsePostRepository extends JpaRepository<PulsePost, Long> {
    List<PulsePost> findByCampusOrderByCreatedAtDesc(String campus);
}
