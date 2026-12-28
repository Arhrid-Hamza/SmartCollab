package com.smartcollab.chat.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.*;

/** Un problème (type) signalé par un groupe. Les réclamants sont vidés quand il est réglé. */
@Entity
@Table(name = "signal_tickets")
public class SignalTicket {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    public String campus;
    public String niveau;
    public String filiere;
    public String groupe;
    public String type;
    public String state; // OPEN, SENT, FIXED
    public Instant updatedAt;
    @ElementCollection(fetch = FetchType.EAGER) public Set<String> reporters = new HashSet<>();
}
