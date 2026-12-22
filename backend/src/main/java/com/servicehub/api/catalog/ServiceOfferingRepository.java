package com.servicehub.api.catalog;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface ServiceOfferingRepository extends JpaRepository<ServiceOffering, UUID> {
    Page<ServiceOffering> findByProviderId(UUID providerId, Pageable pageable);
    Optional<ServiceOffering> findByIdAndProviderId(UUID id, UUID providerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from ServiceOffering s where s.id = :id and s.providerId = :providerId")
    Optional<ServiceOffering> lockOwned(UUID id, UUID providerId);
}
