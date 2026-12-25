# Unified DNS Dashboard

This project is a centralized management interface that unifies **AdGuard Home** and **Technitium DNS Server** into a "Single Pane of Glass" experience.

## Architecture

We leverage best-in-class open source solutions:

*   **AdGuard Home**: Handles network-wide ad blocking, tracking protection, and recursing.
*   **Technitium DNS**: Handles authoritative DNS zones, advanced records, and DHCP.
*   **Unified Dashboard**: A custom Next.js Web UI that connects to both APIs.

### Split DNS & Active Directory

The system supports a hybrid architecture:
1.  **Standard Zones**: Managed natively in Technitium (e.g. `home.arpa`).
2.  **Split DNS / Conditional Forwarding**: Technitium can forward specific domains (like Active Directory zones) to upstream servers (e.g. Domain Controllers), while resolving everything else locally.

### Quick Start (Standalone Docker)

If you don't want to clone the repository, you can deploy the infrastructure with a single command:

```bash
bash -c "$(wget -qLO - https://raw.githubusercontent.com/D4rk-Sh4dw/dns-server/main/install/standalone_init.sh)"
```

This will download the `docker-compose.yml` and the necessary default configurations.
    *   **Default Login:** `admin` / `admin123`
    *   **AdGuard Direct:** http://localhost/adguard/
    *   **Technitium Direct:** http://localhost/technitium/

### Proxmox / LXC (Docker-in-LXC)

For Proxmox users, the easiest way is to run the Docker setup inside an LXC container.

**Requirements:**
- **Nesting: Enabled** (LXC -> Options -> Features -> Nesting)
- **Linux: Debian or Ubuntu** based LXC.

**Installation:**
1.  Create your LXC container and enable the **Nesting** feature.
2.  Run the following command inside the LXC:
    ```bash
    bash -c "$(wget -qLO - https://raw.githubusercontent.com/D4rk-Sh4dw/dns-server/main/install/lxc_install.sh)"
    ```

## Notifications

The dashboard can notify you about network events. Configure it under **Settings → Notifications**.

*   **Channels:** [ntfy](https://ntfy.sh), Telegram and a generic webhook (JSON POST).
*   **Events:** new DHCP devices, AdGuard Home or Technitium down, failing upstreams, DynDNS errors and paused DNS protection.
*   **Background monitor:** runs every minute. Short outages are debounced (3–10 minutes) and every alert is sent once; resolved events follow after the problem is gone.
*   **Reliable delivery:** events are queued in `notification-state.json` on the data volume and retried with backoff for up to 24 hours, so a short internet outage does not lose messages.
*   **Privacy:** tokens, the webhook URL and the webhook secret stay on the server. They are never sent to the browser and are dropped automatically when a server URL points to a different host.
*   **New devices:** the first round is silent and only baselines known clients, so enabling notifications does not flood you with every device already on the network.

Configuration is stored in `notification-config.json` (mode `0600`) on the same data volume as the other settings.

## Security monitoring

The dashboard watches new DNS queries and reports suspicious behaviour under **Security** (`/security`).

*   **What is detected:** malware and phishing domains, attempts to bypass the DNS filter (DoH, VPN, Tor, relays), DNS tunnels, unusual query or NXDOMAIN volumes, new domains on otherwise quiet devices, bursts of never-seen domains, repeated failed dashboard logins and – when OPNsense is connected – IDS alerts and direct DNS access past the DNS server.
*   **Learning phase:** for the first days (default 7) the monitor only learns which domains are usual in your network. New domains are reported after that, so a fresh installation does not flag everything.
*   **Privacy:** no copy of the query log is kept. Known domains are stored only as hashes. For a normal computer the domains it browses are not stored either – only the list of domains that are new to the whole network, plus counters per device. Incidents and new domains are deleted after the retention period (default 30 days), and the whole monitor can be switched off at any time.
*   **Limits:** DNS monitoring cannot see devices that bypass your DNS server with hard-coded IP addresses. Such traffic only shows up when OPNsense is connected and logs the firewall rule.
*   **Login lockout:** repeated failed logins are reported as a high incident, and the source address is locked for a while. Behind another reverse proxy the lockout applies to the proxy IP unless nginx is configured to pass the real client IP.
*   **OPNsense setup:** to use the IDS and firewall detectors, create an API user with the privileges for IDS alerts and the firewall log, and enable logging on the firewall rule that blocks or redirects DNS traffic. The status of both detectors is shown under **Security → Settings**.
*   **Netzprüfung:** the `/exposure` page only observes own-device ports, certificate expiry and the outside view (OPNsense port forwards, dangling DNS, certificate transparency) – setup: [docs/netzpruefung.md](docs/netzpruefung.md).
*   **Fallen & Protokolle:** the `/sensors` page observes only: decoy ports (honeypot), login attacks in syslog and unusual uploads from OPNsense NetFlow, plus a weekly report over the existing notification channels – setup: [docs/fallen-und-protokolle.md](docs/fallen-und-protokolle.md).

## Device protection (Wazuh)

The dashboard can connect to a Wazuh 5 server and explain its findings in plain language under **Device protection (Wazuh)** (`/wazuh`). It shows a green, yellow, red or grey light per computer, lists known security holes of installed programs and explains what to do. Wazuh only watches: nothing is blocked.

Setup, firewall advice and how to remove an agent: [docs/wazuh.md](docs/wazuh.md).

*   **Updates (PatchMon):** the `/patchmon` page shows open (security) updates on Linux hosts and lets you start an update yourself after confirmation – setup: [docs/patchmon.md](docs/patchmon.md).

*   **Automatik:** the **Security → Automation** tab can block devices or attacker addresses when an incident appears. It is off by default, new rules start as trial runs, and account locking is never automated. Details: [docs/automatik.md](docs/automatik.md).

## Configuration

All configuration is stored in a **`.env`** file (never overwritten by updates). The `docker-compose.yml` references these variables with `${VAR}` syntax.

1. Copy `.env.example` to `.env` and adjust values:
   ```bash
   cp .env.example .env
   nano .env
   ```
2. Restart services to apply changes:
   ```bash
   docker compose up -d
   ```

> [!NOTE]
> The `.env` file is created automatically during installation. For existing installations, the update script will create it from `.env.example` if missing.

## Updating

### Git-based Installation (LXC / Cloned Repo)

```bash
git pull
docker compose up -d --build
```

### Standalone Installation (wget-based)

Use the update script – it downloads the latest files while **keeping your `.env` configuration safe**:

```bash
bash install/update.sh
```

Or run it directly from GitHub without cloning:

```bash
bash -c "$(wget -qLO - https://raw.githubusercontent.com/D4rk-Sh4dw/dns-server/main/install/update.sh)"
```

The script will auto-detect your installation directory. If it can't find it, you'll be prompted to enter the path interactively. You can also specify it upfront:

```bash
INSTALL_DIR=/opt/dns-server bash -c "$(wget -qLO - https://raw.githubusercontent.com/D4rk-Sh4dw/dns-server/main/install/update.sh)"
```

> [!NOTE]
> The update script detects your installation type automatically (Git vs standalone) and handles both. It also takes care of configuration migrations (e.g. deleting Technitium's `webservice.config` when new environment variables need to take effect).

For standalone installations, a locally customised `docker-compose.yml` is never overwritten: the update script keeps your file, saves the new upstream version as `docker-compose.yml.new`, and prints a notice (repeated in the final summary). Compare with `diff docker-compose.yml docker-compose.yml.new` and merge any changes manually. An unmodified file is replaced automatically (the previous version is saved as `docker-compose.yml.bak`), using `.docker-compose.yml.dist` as the baseline of the last installed upstream version.

## Managing Filter Lists (CSV Support)

The dashboard supports managing blocklists and whitelists via CSV files hosted on GitHub or uploaded manually.

### 1. CSV Format

**Blocklist (`blocklists.csv`):**
```csv
enabled,url,name,id
true,https://example.com/list.txt,My Blocklist,1
false,https://example.com/other.txt,Disabled List,2
```

**Whitelist (`whitelists.csv`):**
Supports both the CSV format above OR standard AdGuard rule format:
```text
@@||example.com^$important
@@||trusted.org^
```

### 2. Loading from GitHub

To automatically load lists from a repository:
1.  Upload your CSV to GitHub.
2.  Get the **Raw URL**.
3.  Configure it in `.env` (frontend) or `frontend/config/csv-config.ts`.

### 3. Manual Import

1.  Go to **Filtering**.
2.  Click **"Import CSV"**.
3.  Upload your file and select which lists to apply.

## Security Best Practices

> [!WARNING]
> **Change Default Credentials Immediately!**
> The default credentials (`admin` / `admin123`) are publicly known and must be changed before exposing your system to any network.

### Required Environment Variables

The following environment variables **must** be set in your `.env` file:

- `ADMIN_USER` - Dashboard login username
- `ADMIN_PASSWORD` - Dashboard login password
- `AUTH_SECRET` - Secret key for session encryption (use a strong random string)
- `ADGUARD_USER` - AdGuard Home username
- `ADGUARD_PASS` - AdGuard Home password
- `TECHNITIUM_USER` - Technitium DNS admin username
- `TECHNITIUM_PASSWORD` - Technitium DNS admin password

Optional: `TZ` sets the container time zone used by the weekly report schedule (default `Europe/Berlin`).

### OPNsense Integration (Optional)

If you're integrating with OPNsense that uses a self-signed certificate:
- The system supports SSL verification bypass per-request (not globally)
- Configure `skip_ssl_verify: true` in your OPNsense configuration
- This is safe as it only affects OPNsense API calls

### Cloudflare DNS Integration (Optional)

You can push DNS zones directly to Cloudflare from the dashboard. This creates the zone in Cloudflare and automatically adds A/AAAA records pointing to your public IP.

**Option 1: Environment Variables (in `.env`)**
```bash
CLOUDFLARE_EMAIL=your-email@example.com
CLOUDFLARE_API_TOKEN=your-zone-api-token  # Recommended
# OR for full access:
CLOUDFLARE_API_KEY=your-global-api-key
```

**Option 2: Settings Page (Browser-side)**
1. Go to **Settings** in the dashboard
2. Scroll to **Cloudflare DNS Integration**
3. Choose authentication type:
   - **Zone API Token** (recommended): Create in Cloudflare Dashboard with `Zone:Read` and `Zone:DNS:Write` permissions
   - **Global API Key**: Use with your Cloudflare email
4. Click **Test Connection** to verify
5. Click **Save Cloudflare Config**

**Using Cloudflare Push:**
1. When creating a new zone, check **"Push to Cloudflare"**
2. Enter your **Public IP** for A/AAAA records
3. The zone will be created in both Technitium (local) and Cloudflare (public)

### Direct Access to AdGuard/Technitium

> [!IMPORTANT]
> **Authentication Required**
> 
> Direct access to `/adguard/` and `/technitium/` routes requires Dashboard authentication. You must login to the Dashboard first before accessing these routes directly.

**How it works:**
1. Login to the Dashboard at `http://localhost/`
2. After authentication, you can access:
   - AdGuard UI: `http://localhost/adguard/`
   - Technitium UI: `http://localhost/technitium/`
3. Autologin will work automatically for authenticated users

**Security Note:** Unauthenticated users are redirected to the login page.

## Security & Passwords

The system uses centralized credentials to enable the "Single Pane of Glass" experience and autologin features. If you change a password, you must update it in your `.env` file to keep the services connected.

### 1. Changing Technitium DNS Password
1.  Open the **Technitium UI** (directly or via Dashboard).
2.  Go to **Settings -> User Accounts** and change the password for `admin`.
3.  Update `TECHNITIUM_PASSWORD` in your `.env` file.
4.  Restart with `docker compose up -d`.

### 2. Changing AdGuard Home Password
1.  Open the **AdGuard UI** (directly or via Dashboard).
2.  Go to **Settings -> General Settings** and change the password for your user.
3.  Update `ADGUARD_PASS` in your `.env` file.
4.  Restart with `docker compose up -d`.
    *Note: The Dashboard and Autologin require the clear-text password to communicate with the AdGuard API.*

### 3. Changing Dashboard Login
The main login for the Unified Dashboard is managed solely via environment variables:
1.  Update `ADMIN_USER` and `ADMIN_PASSWORD` in your `.env` file.
2.  Restart with `docker compose up -d`.

## Project Structure

*   `dashboard/` (frontend): Next.js management application.
*   `data/`: Persistent storage for AdGuard and Technitium.
