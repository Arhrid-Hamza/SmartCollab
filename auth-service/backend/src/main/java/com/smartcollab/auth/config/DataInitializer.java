package com.smartcollab.auth.config;

import com.smartcollab.auth.model.Campus;
import com.smartcollab.auth.model.Role;
import com.smartcollab.auth.model.User;
import com.smartcollab.auth.repository.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;


@Configuration
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public DataInitializer(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        // Seed the default administrator only on first startup. Never replace
        // an existing password or delete accounts while the service starts.
        User adminUser = userRepository.findByEmail("admin@emsi-edu.ma").orElse(null);
        if (adminUser == null) {
            adminUser = new User(
                    "admin@emsi-edu.ma",
                    passwordEncoder.encode("admin"),
                    "Direction",
                    "Admin EMSI",
                    Role.ADMIN,
                    Campus.ALL
            );
            adminUser.setBio("Administrateur général EMSI avec supervision globale sur tous les campus et utilisateurs.");
            userRepository.save(adminUser);
            System.out.println("✅ [DataInitializer] Created single admin user: admin@emsi-edu.ma (pwd: admin, role: ADMIN, campus: ALL)");
        } else {
            System.out.println("✅ [DataInitializer] Existing administrator preserved; credentials were not changed.");
        }
    }
}
