package com.servicehub.api.catalog;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface ServiceCategoryRepository extends JpaRepository<ServiceCategory, UUID> {
    Page<ServiceCategory> findByActiveTrue(Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from ServiceCategory c where c.id = :id")
    Optional<ServiceCategory> lockById(UUID id);
}
