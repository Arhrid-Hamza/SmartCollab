package com.smartcollab.chat.repository;

import com.smartcollab.chat.model.PulseVote;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PulseVoteRepository extends JpaRepository<PulseVote, Long> {
    List<PulseVote> findByPollId(Long pollId);
    void deleteByPollId(Long pollId);
}
