package com.smartcollab.chat.repository;

import com.smartcollab.chat.model.SignalTicket;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SignalTicketRepository extends JpaRepository<SignalTicket, Long> {
    List<SignalTicket> findByCampus(String campus);
}
