# syntax=docker/dockerfile:1
# Une seule compilation Maven pour les 6 services, puis une petite image par service
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/root/.m2 mvn -B -DskipTests package

FROM eclipse-temurin:21-jre AS runtime
WORKDIR /app
ENV JAVA_TOOL_OPTIONS="-Xmx256m"
ENTRYPOINT ["java", "-jar", "app.jar"]

FROM runtime AS gateway
COPY --from=build /src/gateway-service/backend/target/gateway-service-*.jar app.jar

FROM runtime AS auth
COPY --from=build /src/auth-service/backend/target/auth-service-*.jar app.jar

FROM runtime AS admin
COPY --from=build /src/admin-service/backend/target/admin-service-*.jar app.jar

FROM runtime AS student
COPY --from=build /src/student-service/backend/target/student-service-*.jar app.jar

FROM runtime AS prof
COPY --from=build /src/prof-service/backend/target/prof-service-*.jar app.jar

FROM runtime AS chat
COPY --from=build /src/chat-service/backend/target/chat-service-*.jar app.jar
