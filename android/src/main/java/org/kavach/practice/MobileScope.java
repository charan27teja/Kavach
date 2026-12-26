package org.kavach.practice;

import java.net.URI;

// A build has exactly one trusted phone listener. Neither intents nor QR text
// can choose a server or supply an officer route.
final class MobileScope {
    private final URI origin;
    private final boolean crew;

    MobileScope(String address, boolean crew) {
        origin = URI.create(address);
        this.crew = crew;
        if (!"https".equals(origin.getScheme()) || origin.getHost() == null ||
                origin.getRawUserInfo() != null || origin.getRawQuery() != null ||
                origin.getRawFragment() != null || !origin.getRawPath().isEmpty() ||
                origin.getPort() == 0 || origin.getPort() > 65535 ||
                origin.getRawAuthority().endsWith(":")) {
            throw new IllegalArgumentException("Configure a dedicated HTTPS practice origin");
        }
    }

    String start() {
        return origin + (crew ? "/crew-practice.html" : "/resident?city=hyderabad&kavach=jal");
    }

    boolean sameOrigin(String address) {
        try {
            URI other = URI.create(address);
            return origin.getScheme().equals(other.getScheme()) &&
                origin.getRawAuthority().equalsIgnoreCase(other.getRawAuthority());
        } catch (IllegalArgumentException | NullPointerException invalid) {
            return false;
        }
    }

    boolean page(String address) {
        if (!sameOrigin(address)) return false;
        URI url = URI.create(address);
        String path = url.getRawPath();
        if (crew) return "/crew-practice.html".equals(path) && url.getRawQuery() == null &&
            (url.getRawFragment() == null || url.getRawFragment().matches("pair=[a-f0-9]{48}"));
        return "/resident".equals(path) || "/resident/".equals(path) || "/quick".equals(path);
    }
}
