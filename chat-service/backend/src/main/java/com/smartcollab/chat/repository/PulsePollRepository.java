package com.smartcollab.chat.repository;

import com.smartcollab.chat.model.PulsePoll;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PulsePollRepository extends JpaRepository<PulsePoll, Long> {
    List<PulsePoll> findByCampusOrderByStartAtDesc(String campus);
}
