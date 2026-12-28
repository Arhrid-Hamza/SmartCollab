package com.smartcollab.chat.controller;

import com.smartcollab.chat.model.SignalTicket;
import com.smartcollab.chat.repository.SignalTicketRepository;
import com.smartcollab.chat.security.AuthenticatedUser;
import com.smartcollab.chat.service.PulseMember;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/v1/chat/pulse/signals")
@PreAuthorize("hasAnyRole('STUDENT','CAMPUS_ADMIN')")
public class SignalController {
    public record Report(String type) {}
    public record Action(String state) {}
    public record Ticket(Long id, String niveau, String filiere, String groupe, String type, String state,
                         Instant updatedAt, int count, boolean reported) {}

    private final SignalTicketRepository tickets;
    private final PulseMember members;
    private final SimpMessagingTemplate broker;

    public SignalController(SignalTicketRepository tickets, PulseMember members, SimpMessagingTemplate broker) {
        this.tickets = tickets;
        this.members = members;
        this.broker = broker;
    }

    /** L'admin voit tout son campus, l'étudiant uniquement son groupe. */
    @GetMapping
    public List<Ticket> list(Authentication auth) {
        PulseMember.Me me = me(auth);
        boolean admin = auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_CAMPUS_ADMIN"));
        return tickets.findByCampus(me.campus()).stream()
                .filter(t -> admin || sameGroup(t, me))
                .map(t -> new Ticket(t.id, t.niveau, t.filiere, t.groupe, t.type, t.state, t.updatedAt,
                        t.reporters.size(), t.reporters.contains(uid(auth))))
                .toList();
    }

    @PostMapping
    @PreAuthorize("hasRole('STUDENT')")
    public synchronized void report(@RequestBody Report body, Authentication auth) {
        PulseMember.Me me = me(auth);
        if (me.niveau() == null || me.filiere() == null || me.groupe() == null)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Profil sans groupe");
        if (body.type() == null || !List.of("WIFI", "MATERIEL", "SALLE", "PROF").contains(body.type()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        SignalTicket t = tickets.findByCampus(me.campus()).stream()
                .filter(x -> x.type.equals(body.type()) && sameGroup(x, me)).findFirst().orElseGet(SignalTicket::new);
        if (t.state == null || "FIXED".equals(t.state)) {
            t.campus = me.campus();
            t.niveau = me.niveau();
            t.filiere = me.filiere();
            t.groupe = me.groupe();
            t.type = body.type();
            t.state = "OPEN";
            t.updatedAt = Instant.now();
        }
        if (!t.reporters.add(uid(auth))) throw new ResponseStatusException(HttpStatus.CONFLICT, "Déjà signalé");
        save(t);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('CAMPUS_ADMIN')")
    public synchronized void act(@PathVariable("id") Long id, @RequestBody Action body, Authentication auth) {
        String campus = me(auth).campus();
        SignalTicket t = tickets.findById(id).filter(x -> x.campus.equals(campus))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        boolean send = "SENT".equals(body.state()) && "OPEN".equals(t.state);
        boolean fix = "FIXED".equals(body.state()) && !"FIXED".equals(t.state);
        if (!send && !fix) throw new ResponseStatusException(HttpStatus.CONFLICT);
        t.state = body.state();
        t.updatedAt = Instant.now();
        if (fix) t.reporters.clear(); // les boutons des étudiants se débloquent
        save(t);
    }

    private void save(SignalTicket t) {
        tickets.save(t);
        broker.convertAndSend("/topic/pulse/" + t.campus, "signal");
    }

    private static boolean sameGroup(SignalTicket t, PulseMember.Me me) {
        return t.niveau.equalsIgnoreCase(me.niveau()) && t.filiere.equalsIgnoreCase(me.filiere()) && t.groupe.equalsIgnoreCase(me.groupe());
    }

    private PulseMember.Me me(Authentication auth) { return members.of((String) auth.getCredentials()); }

    private static String uid(Authentication auth) { return ((AuthenticatedUser) auth.getPrincipal()).userId().toString(); }
}
