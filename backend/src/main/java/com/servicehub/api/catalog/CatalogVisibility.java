package com.servicehub.api.catalog;

/** SQL predicates for queries joining services s, provider_profiles p, users u and service_categories c. */
public final class CatalogVisibility {
    private CatalogVisibility() {}

    public static final String PROVIDER = "p.status='ACTIVE' AND NOT p.admin_restricted AND u.status='ACTIVE' AND u.role='PROVIDER'";
    public static final String SERVICE = "s.status='ACTIVE' AND c.active AND " + PROVIDER;
}
