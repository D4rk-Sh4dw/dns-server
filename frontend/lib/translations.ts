export type Language = 'en' | 'de';

export type TranslationKeys =
    | 'overview.title'
    | 'nav.overview'
    | 'nav.adguard_controls'
    | 'nav.filtering'
    | 'nav.forwarding'
    | 'nav.service_blocking'
    | 'nav.client_management'
    | 'nav.query_log'
    | 'nav.technitium_controls'
    | 'nav.zones_records'
    | 'nav.system'
    | 'nav.dhcp'
    | 'nav.advanced'
    | 'nav.settings'
    | 'nav.diagnose'
    | 'user.admin'
    | 'user.logout'
    | 'app.title'
    | 'settings.title'
    | 'settings.subtitle'
    | 'settings.system_status'
    | 'settings.refresh'
    | 'settings.adguard'
    | 'settings.adguard_desc'
    | 'settings.connected'
    | 'settings.error'
    | 'settings.technitium'
    | 'settings.technitium_desc'
    | 'settings.dhcp'
    | 'settings.dhcp_desc'
    | 'settings.active'
    | 'settings.waiting'
    | 'settings.backup_restore'
    | 'settings.export_config'
    | 'settings.export_desc'
    | 'settings.download_backup'
    | 'settings.import_config'
    | 'settings.import_desc'
    | 'settings.warning'
    | 'settings.select_file'
    | 'dashboard.title'
    | 'dashboard.subtitle'
    | 'dashboard.total_queries'
    | 'dashboard.threats_blocked'
    | 'dashboard.protection'
    | 'dashboard.performance'
    | 'dashboard.last_24h'
    | 'dashboard.blocked'
    | 'dashboard.active'
    | 'dashboard.disabled'
    | 'dashboard.status_ok'
    | 'dashboard.status_error'
    | 'dashboard.avg_time'
    | 'dashboard.dns_traffic'
    | 'dashboard.queries_per_hour'
    | 'dashboard.top_queried'
    | 'dashboard.top_blocked'
    | 'dashboard.top_clients'
    | 'dashboard.infra_status'
    | 'dashboard.operational'
    | 'dashboard.disconnected'
    | 'dashboard.primary_dns'
    | 'dashboard.recursive_resolver'
    | 'dashboard.dashboard_api'
    | 'dashboard.no_records'
    | 'dashboard.unknown'
    | 'dashboard.upstream_response_times'
    | 'dashboard.upstream_server'
    | 'dashboard.upstream_avg_time'
    | 'dashboard.upstream_queries'
    | 'dashboard.ms'
    // Filtering
    | 'filtering.title'
    | 'filtering.subtitle'
    | 'filtering.global_rules'
    | 'filtering.client_rules'
    | 'filtering.protection_settings'
    | 'filtering.dns_protection'
    | 'filtering.dns_protection_desc'
    | 'filtering.parental_control'
    | 'filtering.parental_control_desc'
    | 'filtering.safe_browsing'
    | 'filtering.safe_browsing_desc'
    | 'filtering.safe_search'
    | 'filtering.safe_search_desc'
    | 'filtering.global_custom_rules'
    | 'filtering.global_custom_rules_desc'
    | 'filtering.add_rule'
    | 'filtering.syntax_examples'
    | 'filtering.filter_blocklists'
    | 'filtering.filter_blocklists_desc'
    | 'filtering.allow_whitelists'
    | 'filtering.allow_whitelists_desc'
    | 'filtering.refresh_lists'
    | 'filtering.browse_predefined'
    | 'filtering.import_csv'
    | 'filtering.add_list'
    | 'filtering.add_whitelist'
    | 'filtering.add_blocklist'
    | 'filtering.edit_list'
    | 'filtering.name'
    | 'filtering.url'
    | 'filtering.cancel'
    | 'filtering.add'
    | 'filtering.save'
    | 'filtering.add_custom_rule'
    | 'filtering.browse_whitelists'
    | 'filtering.browse_blocklists'
    | 'filtering.search_lists'
    | 'filtering.select_all_available'
    | 'filtering.deselect_all'
    | 'filtering.loading_lists'
    | 'filtering.failed_load_csv'
    | 'filtering.showing_fallback'
    | 'filtering.added'
    | 'filtering.select'
    | 'filtering.selected'
    | 'filtering.no_results'
    | 'filtering.lists_selected'
    | 'filtering.clear_selection'
    | 'filtering.add_selected_lists'
    | 'filtering.adding'
    | 'filtering.upload_csv_desc'
    | 'filtering.click_upload'
    | 'filtering.drag_drop'
    | 'filtering.supports_csv'
    | 'filtering.parsing_csv'
    | 'filtering.found_lists'
    | 'filtering.selected_import'
    | 'filtering.select_all'
    | 'filtering.upload_different'
    | 'filtering.import_lists'
    | 'filtering.client_selector_label'
    | 'filtering.choose_client'
    | 'filtering.configure_new_client'
    | 'filtering.new_client_desc'
    | 'filtering.client_name'
    | 'filtering.ip_address'
    | 'filtering.mac_address'
    | 'filtering.create_client'
    | 'filtering.blocked_domains'
    | 'filtering.blocked_domains_desc'
    | 'filtering.allowed_domains'
    | 'filtering.allowed_domains_desc'
    | 'filtering.no_blocked_domains'
    | 'filtering.no_allowed_domains'
    | 'filtering.select_client_msg'
    | 'filtering.temporarily_disable'
    | 'filtering.stay_off'
    | 'filtering.protection_paused'
    | 'filtering.enable_now'
    | 'filtering.configured_clients'
    | 'filtering.recognized_devices'
    | 'filtering.no_clients_found'
    | 'filtering.suggested'
    | 'filtering.optional'
    | 'filtering.failed_pause_timer'
    | 'filtering.failed_update_protection'
    | 'filtering.action_failed'
    // Forwarding
    | 'forwarding.title'
    | 'forwarding.subtitle'
    | 'forwarding.adguard_upstreams'
    | 'forwarding.adguard_upstreams_desc'
    | 'forwarding.save_changes'
    | 'forwarding.predefined_providers'
    | 'forwarding.ip_or_url'
    | 'forwarding.upstream_placeholder'
    | 'forwarding.no_upstreams'
    | 'forwarding.save_upstream_error'
    | 'forwarding.fetch_data_error'
    | 'forwarding.technitium_zones'
    | 'forwarding.technitium_zones_desc'
    | 'forwarding.technitium_controls'
    | 'forwarding.domain_zone'
    | 'forwarding.type'
    | 'forwarding.target_forwarder'
    | 'forwarding.status'
    | 'forwarding.managed_by'
    | 'forwarding.ad_domain'
    | 'forwarding.technitium_zone'
    | 'forwarding.local'
    | 'forwarding.no_zones'
    // Services
    | 'services.title'
    | 'services.subtitle'
    | 'services.pause_blocking'
    | 'services.time_zone'
    | 'services.start_time'
    | 'services.end_time'
    | 'services.days'
    | 'services.save_schedule'
    | 'services.saving'
    | 'services.schedule_saved'
    | 'services.blocked_services'
    | 'services.filter_services'
    | 'services.no_services_found'
    // Clients
    | 'clients.title'
    | 'clients.subtitle'
    | 'clients.add_client'
    | 'clients.search_placeholder'
    | 'clients.failed_load'
    | 'clients.no_clients'
    | 'clients.edit_client'
    | 'clients.add_new_client'
    | 'clients.basic_info'
    | 'clients.client_name'
    | 'clients.identifiers'
    | 'clients.tags'
    | 'clients.protection_settings'
    | 'clients.global_settings'
    | 'clients.use_global'
    | 'clients.dns_filtering'
    | 'clients.safe_browsing'
    | 'clients.parental_control'
    | 'clients.safe_search'
    | 'clients.whitelist'
    | 'clients.whitelist_desc'
    | 'clients.no_whitelist'
    | 'clients.create_first'
    | 'clients.blocklist'
    | 'clients.blocklist_desc'
    | 'clients.no_blocklist'
    | 'clients.blocked_services'
    | 'clients.blocked_services_desc'
    | 'clients.use_global_blocked'
    | 'clients.use_global_blocked_desc'
    | 'clients.block_all'
    | 'clients.unblock_all'
    | 'clients.delete_client'
    | 'clients.delete_confirm'
    // Logs
    | 'logs.title'
    | 'logs.subtitle'
    | 'logs.clear_logs'
    | 'logs.clear_confirm'
    | 'logs.search_placeholder'
    | 'logs.all_queries'
    | 'logs.blocked'
    | 'logs.blocked_services'
    | 'logs.blocked_threats'
    | 'logs.blocked_parental'
    | 'logs.processed'
    | 'logs.filtered'
    | 'logs.rewritten'
    | 'logs.safe_search'
    | 'logs.time'
    | 'logs.status'
    | 'logs.client'
    | 'logs.domain'
    | 'logs.answer_upstream'
    | 'logs.no_logs'
    | 'logs.load_more'
    | 'logs.client_details'
    | 'logs.ip_address'
    | 'logs.hostname'
    | 'logs.proto'
    | 'logs.response_info'
    | 'logs.whitelist_global'
    | 'logs.block_global'
    | 'logs.elapsed'
    | 'logs.upstream'
    | 'logs.client_operations'
    | 'logs.unconfigured_client'
    | 'logs.no_client_ip'
    | 'logs.create_client'
    | 'logs.create_client_desc'
    | 'logs.detected_hostname'
    | 'logs.select_client'
    | 'logs.block_client'
    | 'logs.whitelist_client'
    | 'logs.question'
    | 'logs.matched_rules'
    | 'logs.list_id'
    | 'logs.answer'
    | 'logs.type'
    | 'logs.value'
    | 'logs.ttl'
    | 'logs.view_json'
    // Zones
    | 'zones.title'
    | 'zones.subtitle'
    | 'zones.search_placeholder'
    | 'zones.reset_cache'
    | 'zones.refresh'
    | 'zones.add_zone'
    | 'zones.error'
    | 'zones.zone_domain'
    | 'zones.type'
    | 'zones.target'
    | 'zones.status'
    | 'zones.actions'
    | 'zones.active_directory'
    | 'zones.reverse_dns'
    | 'zones.primary'
    | 'zones.internal'
    | 'zones.active'
    | 'zones.pending'
    | 'zones.delete_zone_confirm'
    | 'zones.delete_ad_confirm'
    | 'zones.no_zones_match'
    | 'zones.no_zones_configured'
    | 'zones.loading'
    | 'zones.add_dns_zone'
    | 'zones.custom_zone'
    | 'zones.custom_zone_desc'
    | 'zones.ad_domain'
    | 'zones.ad_domain_desc'
    | 'zones.reverse_dns_desc'
    | 'zones.ad_domain_name'
    | 'zones.subnet'
    | 'zones.zone_name'
    | 'zones.will_create_zone'
    | 'zones.dc_ips'
    | 'zones.dc_ips_desc'
    | 'zones.zone_type'
    | 'zones.upstream_provider'
    | 'zones.select_provider'
    | 'zones.forwarder_ip'
    | 'zones.protocol'
    | 'zones.forwarder_desc'
    | 'zones.ad_mode_desc'
    | 'zones.custom_mode_desc'
    | 'zones.conditional_forwarder_desc'
    | 'zones.manual_records_desc'
    | 'zones.forwarding_notice'
    | 'zones.creating'
    | 'zones.add_ad_domain'
    | 'zones.create_zone'
    | 'zones.cache_cleared'
    | 'zones.cache_clear_error'
    | 'zones.cache_clear_confirm'
    | 'zones.enter_dc_ip'
    | 'zones.enter_forwarder_ip'
    | 'zones.failed_create'
    | 'zones.failed_delete'
    | 'zones.technitium_docker'
    | 'zones.technitium_docker'
    // DHCP
    | 'dhcp.title'
    | 'dhcp.subtitle'
    | 'dhcp.technitium_leases'
    | 'dhcp.adguard_dhcp'
    | 'dhcp.opnsense_discovery'
    | 'dhcp.create_scope'
    | 'dhcp.static_lease'
    | 'dhcp.ip_range'
    | 'dhcp.gateway'
    | 'dhcp.mask'
    | 'dhcp.dns_servers'
    | 'dhcp.lease_time'
    | 'dhcp.active_leases'
    | 'dhcp.available'
    | 'dhcp.hostname'
    | 'dhcp.ip'
    | 'dhcp.mac'
    | 'dhcp.type'
    | 'dhcp.expires'
    | 'dhcp.actions'
    | 'dhcp.unknown'
    | 'dhcp.no_leases'
    | 'dhcp.opnsense_no_leases'
    | 'dhcp.opnsense_not_configured'
    | 'dhcp.add_static'
    | 'dhcp.scope_name'
    | 'dhcp.start_ip'
    | 'dhcp.end_ip'
    | 'dhcp.description'
    | 'dhcp.enable_scope'
    | 'dhcp.disable_scope'
    | 'dhcp.delete_scope'
    | 'dhcp.scope_modal_title_create'
    | 'dhcp.scope_modal_title_edit'
    | 'dhcp.tab_general'
    | 'dhcp.tab_dns'
    | 'dhcp.tab_network'
    | 'dhcp.tab_advanced'
    | 'dhcp.ping_check'
    | 'dhcp.enable_ping_check'
    | 'dhcp.timeout'
    | 'dhcp.retries'
    | 'dhcp.domain_name'
    | 'dhcp.dns_updates'
    | 'dhcp.enable_dns_updates'
    | 'dhcp.overwrite_records'
    | 'dhcp.ntp_servers'
    | 'dhcp.boot_file'
    | 'dhcp.next_server'
    | 'dhcp.reserved_only'
    | 'dhcp.block_macs'
    | 'dhcp.ignore_client_id'
    | 'dhcp.delete_scope_confirm'
    | 'dhcp.delete_lease_confirm'
    | 'dhcp.offer_delay'
    | 'dhcp.custom_dns'
    | 'dhcp.create_first_scope'
    | 'dhcp.create_first_scope_desc'
    | 'dhcp.adguard_status'
    | 'dhcp.server_disabled'
    | 'dhcp.enable_dhcp_desc'
    | 'dhcp.sync_dns'
    | 'dhcp.no_description'
    | 'dhcp.scope_name_placeholder'
    | 'dhcp.scope_name_help'
    | 'dhcp.lease_time_help'
    | 'dhcp.offer_delay_help'
    | 'dhcp.ping_check_help'
    | 'dhcp.domain_name_help'
    | 'dhcp.dns_updates_help'
    | 'dhcp.overwrite_records_help'
    | 'dhcp.dns_servers_help'
    | 'dhcp.dns_servers_placeholder'
    | 'dhcp.dns_servers_input_help'
    | 'dhcp.ntp_servers_help'
    | 'dhcp.boot_file_help'
    | 'dhcp.next_server_help'
    | 'dhcp.reserved_only_help'
    | 'dhcp.block_macs_help'
    | 'dhcp.ignore_client_id_help'
    // Common
    | 'common.save_changes'
    | 'common.error'
    | 'common.cancel'
    | 'common.add'
    | 'common.save'
    | 'common.delete'
    | 'common.retry'
    | 'common.loading'
    | 'common.optional'
    // Diagnosis
    | 'diagnose.title'
    | 'diagnose.subtitle'
    | 'diagnose.form.domain'
    | 'diagnose.form.domain_placeholder'
    | 'diagnose.form.device'
    | 'diagnose.form.device_placeholder'
    | 'diagnose.form.device_hint'
    | 'diagnose.form.type'
    | 'diagnose.device_detail.dhcp'
    | 'diagnose.device_detail.auto'
    | 'diagnose.device_detail.client'
    | 'diagnose.device_detail.client_id'
    | 'diagnose.form.submit'
    | 'diagnose.form.running'
    | 'diagnose.invalid_domain'
    | 'diagnose.invalid_client'
    | 'diagnose.invalid_type'
    | 'diagnose.failed'
    | 'diagnose.loading'
    | 'diagnose.verdict.blocked'
    | 'diagnose.verdict.blocked_desc'
    | 'diagnose.verdict.blocked_cname_desc'
    | 'diagnose.verdict.rewritten'
    | 'diagnose.verdict.rewritten_desc'
    | 'diagnose.verdict.safesearch'
    | 'diagnose.verdict.safesearch_desc'
    | 'diagnose.verdict.upstream_blocked'
    | 'diagnose.verdict.upstream_blocked_desc'
    | 'diagnose.verdict.nxdomain'
    | 'diagnose.verdict.nxdomain_desc'
    | 'diagnose.verdict.no_data'
    | 'diagnose.verdict.no_data_desc'
    | 'diagnose.verdict.resolve_failed'
    | 'diagnose.verdict.resolve_failed_desc'
    | 'diagnose.verdict.ok'
    | 'diagnose.verdict.ok_desc'
    | 'diagnose.verdict.unknown'
    | 'diagnose.verdict.unknown_desc'
    | 'diagnose.warning.title'
    | 'diagnose.warning.protection_paused'
    | 'diagnose.warning.filtering_disabled'
    | 'diagnose.warning.client_filtering_disabled'
    | 'diagnose.warning.client_not_supported'
    | 'diagnose.warning.zone_not_forwarded'
    | 'diagnose.warning.zone_disabled'
    | 'diagnose.warning.adguard_unavailable'
    | 'diagnose.warning.filtering_unavailable'
    | 'diagnose.warning.dns_config_unavailable'
    | 'diagnose.warning.clients_unavailable'
    | 'diagnose.warning.dhcp_unavailable'
    | 'diagnose.warning.technitium_unavailable'
    | 'diagnose.warning.technitium_leases_unavailable'
    | 'diagnose.warning.filter_check_unavailable'
    | 'diagnose.warning.cname_check_unavailable'
    | 'diagnose.warning.querylog_unavailable'
    | 'diagnose.warning.answer_unavailable'
    | 'diagnose.step1_title'
    | 'diagnose.step1_desc'
    | 'diagnose.step2_title'
    | 'diagnose.step2_desc'
    | 'diagnose.step3_title'
    | 'diagnose.step3_desc'
    | 'diagnose.reason'
    | 'diagnose.matched_rule'
    | 'diagnose.list'
    | 'diagnose.list_number'
    | 'diagnose.service'
    | 'diagnose.rewrite_target'
    | 'diagnose.custom_rules'
    | 'diagnose.blocked_cname'
    | 'diagnose.upstreams'
    | 'diagnose.no_upstreams'
    | 'diagnose.rule_source'
    | 'diagnose.source.client'
    | 'diagnose.source.global'
    | 'diagnose.via_technitium'
    | 'diagnose.direct'
    | 'diagnose.zone'
    | 'diagnose.no_zone'
    | 'diagnose.zone_disabled'
    | 'diagnose.rcode'
    | 'diagnose.records'
    | 'diagnose.no_records'
    | 'diagnose.answer_server'
    | 'diagnose.answer_time'
    | 'diagnose.answer_error'
    | 'diagnose.not_queried'
    | 'diagnose.filter_unavailable'
    | 'diagnose.no_filter_rule'
    | 'diagnose.recent_title'
    | 'diagnose.recent_desc'
    | 'diagnose.recent_empty_title'
    | 'diagnose.recent_empty_desc'
    | 'diagnose.table.time'
    | 'diagnose.table.client'
    | 'diagnose.table.reason'
    | 'diagnose.table.upstream'
    | 'diagnose.table.duration'
    | 'diagnose.unblock_title'
    | 'diagnose.unblock_scope'
    | 'diagnose.scope_everyone'
    | 'diagnose.scope_device'
    | 'diagnose.unblock_duration'
    | 'diagnose.duration_1h'
    | 'diagnose.duration_permanent'
    | 'diagnose.unblock_submit'
    | 'diagnose.unblock_working'
    | 'diagnose.unblock_success'
    | 'diagnose.unblock_permanent'
    | 'diagnose.unblock_failed'
    | 'diagnose.unblocks_title'
    | 'diagnose.unblocks_empty'
    | 'diagnose.unblocks_everyone'
    | 'diagnose.unblocks_remaining'
    | 'diagnose.unblocks_minutes'
    | 'diagnose.unblocks_hours'
    | 'diagnose.unblocks_end'
    | 'diagnose.unblocks_ended'
    | 'diagnose.unblocks_end_failed'
    | 'diagnose.open_rewrites'
    | 'diagnose.verdict.zone_not_forwarded'
    | 'diagnose.verdict.zone_not_forwarded_desc'
    | 'diagnose.open_rules'
    | 'diagnose.reason.FilteredBlackList'
    | 'diagnose.reason.blocked_cname'
    | 'diagnose.reason.FilteredSafeBrowsing'
    | 'diagnose.reason.FilteredParental'
    | 'diagnose.reason.FilteredInvalid'
    | 'diagnose.reason.FilteredBlockedService'
    | 'diagnose.reason.Rewrite'
    | 'diagnose.reason.RewriteEtcHosts'
    | 'diagnose.reason.RewriteRule'
    | 'diagnose.reason.FilteredSafeSearch'
    | 'diagnose.reason.NotFilteredNotFound'
    | 'diagnose.reason.NotFilteredWhiteList'
    | 'diagnose.reason.other'
    // Forwarding rules & rewrites tabs
    | 'forwarding.tab_rules'
    | 'forwarding.tab_rewrites'
    | 'forwarding.rules_desc'
    | 'forwarding.add_rule'
    | 'forwarding.domains'
    | 'forwarding.domains_hint'
    | 'forwarding.servers'
    | 'forwarding.servers_hint'
    | 'forwarding.no_rules'
    | 'forwarding.default_upstream'
    | 'forwarding.unqualified_names'
    | 'forwarding.delete_rule_title'
    | 'forwarding.delete_rule_message'
    | 'forwarding.rule_added'
    | 'forwarding.rule_deleted'
    | 'forwarding.rule_failed'
    | 'forwarding.rule_exists'
    | 'forwarding.rewrites_desc'
    | 'forwarding.add_rewrite'
    | 'forwarding.rewrite_domain'
    | 'forwarding.rewrite_answer'
    | 'forwarding.rewrite_type'
    | 'forwarding.rewrite_type_hint'
    | 'forwarding.no_rewrites'
    | 'forwarding.delete_rewrite_title'
    | 'forwarding.delete_rewrite_message'
    | 'forwarding.rewrite_added'
    | 'forwarding.rewrite_deleted'
    | 'forwarding.rewrite_failed'
    // Notifications
    | 'notifications.title'
    | 'notifications.description'
    | 'notifications.enabled'
    | 'notifications.enabled_desc'
    | 'notifications.language'
    | 'notifications.language_desc'
    | 'notifications.language_en'
    | 'notifications.language_de'
    | 'notifications.hours'
    | 'notifications.hours_desc'
    | 'notifications.events_title'
    | 'notifications.event_new_device'
    | 'notifications.event_new_device_desc'
    | 'notifications.event_backend_down'
    | 'notifications.event_backend_down_desc'
    | 'notifications.event_upstream_down'
    | 'notifications.event_upstream_down_desc'
    | 'notifications.event_dyndns_error'
    | 'notifications.event_dyndns_error_desc'
    | 'notifications.event_protection_paused'
    | 'notifications.event_protection_paused_desc'
    | 'notifications.pending_count'
    | 'notifications.pending_desc'
    | 'notifications.channels_title'
    | 'notifications.ntfy'
    | 'notifications.telegram'
    | 'notifications.webhook'
    | 'notifications.server_url'
    | 'notifications.topic'
    | 'notifications.ntfy_hint'
    | 'notifications.token'
    | 'notifications.chat_id'
    | 'notifications.chat_id_hint'
    | 'notifications.telegram_hint'
    | 'notifications.bot_token'
    | 'notifications.webhook_stored_at'
    | 'notifications.webhook_hint'
    | 'notifications.webhook_url'
    | 'notifications.webhook_secret'
    | 'notifications.webhook_signature_hint'
    | 'notifications.secret_stored'
    | 'notifications.secret_placeholder'
    | 'notifications.remove_secret'
    | 'notifications.secret_will_remove'
    | 'notifications.send_test'
    | 'notifications.testing'
    | 'notifications.test_success'
    | 'notifications.test_failed'
    | 'notifications.not_configured'
    | 'notifications.save_first'
    | 'notifications.save'
    | 'notifications.saving'
    | 'notifications.saved'
    | 'notifications.save_failed'
    | 'notifications.loading'
    | 'notifications.load_failed'
    | 'notifications.last_success'
    | 'notifications.last_error'
    | 'notifications.never'
    | 'notifications.active'
    | 'notifications.inactive'
    | 'notifications.error.invalid_ntfy_url'
    | 'notifications.error.invalid_ntfy_topic'
    | 'notifications.error.invalid_telegram_token'
    | 'notifications.error.invalid_telegram_chat'
    | 'notifications.error.invalid_webhook_url'
    | 'notifications.error.invalid_hours'
    | 'notifications.error.no_channel';

export const translations: Record<Language, Record<string, string>> = {
    en: {
        'app.title': 'UnifiedDNS',
        'overview.title': 'Overview',
        'nav.overview': 'Overview',
        'nav.adguard_controls': 'AdGuard Controls',
        'nav.filtering': 'Filtering & Blocklists',
        'nav.forwarding': 'Forwarding / Zones',
        'nav.service_blocking': 'Service Blocking',
        'nav.client_management': 'Client Management',
        'nav.query_log': 'Query Log',
        'nav.technitium_controls': 'Technitium Controls',
        'nav.zones_records': 'Zones & Records',
        'nav.system': 'System',
        'nav.dhcp': 'DHCP Server',
        'nav.advanced': 'Advanced Access',
        'nav.settings': 'Settings',
        'nav.diagnose': 'Diagnosis',
        'user.admin': 'Admin User',
        'user.logout': 'Log Out',
        'settings.title': 'System Settings',
        'settings.subtitle': 'Manage global configurations and integrations.',
        'settings.system_status': 'System Status',
        'settings.refresh': 'Refresh Status',
        'settings.adguard': 'AdGuard Home',
        'settings.adguard_desc': 'Recursive DNS & Filtering',
        'settings.connected': 'Connected',
        'settings.error': 'Error',
        'settings.technitium': 'Technitium DNS',
        'settings.technitium_desc': 'Authoritative DNS',
        'settings.dhcp': 'DHCP Server',
        'settings.dhcp_desc': 'Technitium DHCP',
        'settings.active': 'Active',
        'settings.waiting': 'Waiting...',
        'settings.backup_restore': 'Backup & Restore',
        'settings.export_config': 'Export Configuration',
        'settings.export_desc': 'Download a backup of AdGuard and Technitium configurations.',
        'settings.download_backup': 'Download Backup',
        'settings.import_config': 'Import Configuration',
        'settings.import_desc': 'Restore configuration from a previous backup file.',
        'settings.warning': 'Warning: This will overwrite current settings and restart services.',
        'settings.select_file': 'Select Backup File',
        // Dashboard
        'dashboard.title': 'Network Overview',
        'dashboard.subtitle': 'Real-time status of your unified DNS infrastructure.',
        'dashboard.total_queries': 'Total Queries',
        'dashboard.threats_blocked': 'Threats Blocked',
        'dashboard.protection': 'Protection',
        'dashboard.performance': 'Performance',
        'dashboard.last_24h': 'Last 24h',
        'dashboard.blocked': 'blocked',
        'dashboard.active': 'Active',
        'dashboard.disabled': 'Disabled',
        'dashboard.status_ok': 'All systems go',
        'dashboard.status_error': 'Action required',
        'dashboard.avg_time': 'Avg processing time',
        'dashboard.dns_traffic': 'DNS Traffic (24h)',
        'dashboard.queries_per_hour': 'Queries per hour',
        'dashboard.top_queried': 'Top Queried Domains',
        'dashboard.top_blocked': 'Top Blocked Domains',
        'dashboard.top_clients': 'Top Clients',
        'dashboard.infra_status': 'Infrastructure Status',
        'dashboard.operational': 'Operational',
        'dashboard.disconnected': 'Disconnected',
        'dashboard.primary_dns': 'Primary DNS / Filter',
        'dashboard.recursive_resolver': 'Recursive Resolver',
        'dashboard.dashboard_api': 'Dashboard API',
        'dashboard.no_records': 'No records found',
        'dashboard.unknown': 'Unknown',
        'dashboard.upstream_response_times': 'Upstream Response Times',
        'dashboard.upstream_server': 'Server',
        'dashboard.upstream_avg_time': 'Avg Time',
        'dashboard.upstream_queries': 'Queries',
        'dashboard.ms': 'ms',
        // Filtering
        'filtering.title': 'Filtering & Access Control',
        'filtering.subtitle': 'Manage global lists, per-client rules, and DNS forwarding.',
        'filtering.global_rules': 'Global Rules',
        'filtering.client_rules': 'Client Rules',
        'filtering.protection_settings': 'Protection Settings',
        'filtering.dns_protection': 'DNS Protection',
        'filtering.dns_protection_desc': 'Enable DNS filtering and blocking',
        'filtering.parental_control': 'Parental Control',
        'filtering.parental_control_desc': 'Block adult content',
        'filtering.safe_browsing': 'Safe Browsing',
        'filtering.safe_browsing_desc': 'Block malware and phishing domains',
        'filtering.safe_search': 'Safe Search',
        'filtering.safe_search_desc': 'Enforce safe search on search engines',
        'filtering.global_custom_rules': 'Global Custom Rules',
        'filtering.global_custom_rules_desc': 'Manually block or allow domains for everyone.',
        'filtering.add_rule': 'Add Rule',
        'filtering.syntax_examples': 'Syntax Examples',
        'filtering.filter_blocklists': 'Filter Blocklists',
        'filtering.filter_blocklists_desc': 'DNS requests matching these lists will be blocked.',
        'filtering.allow_whitelists': 'Allow Whitelists',
        'filtering.allow_whitelists_desc': 'Domains matching these lists will always be allowed.',
        'filtering.refresh_lists': 'Refresh lists',
        'filtering.browse_predefined': 'Browse Predefined',
        'filtering.import_csv': 'Import CSV',
        'filtering.add_list': 'Add List',
        'filtering.add_whitelist': 'Add Whitelist',
        'filtering.add_blocklist': 'Add Blocklist',
        'filtering.edit_list': 'Edit List',
        'filtering.name': 'Name',
        'filtering.url': 'URL',
        'filtering.cancel': 'Cancel',
        'filtering.add': 'Add',
        'filtering.save': 'Save',
        'filtering.add_custom_rule': 'Add Custom Rule',
        'filtering.browse_whitelists': 'Browse Whitelists',
        'filtering.browse_blocklists': 'Browse Blocklists',
        'filtering.search_lists': 'Search lists...',
        'filtering.select_all_available': 'Select All Available',
        'filtering.deselect_all': 'Deselect All',
        'filtering.loading_lists': 'Loading lists from GitHub...',
        'filtering.failed_load_csv': 'Failed to load CSV',
        'filtering.showing_fallback': 'Showing fallback lists instead.',
        'filtering.added': 'Added',
        'filtering.select': 'Select',
        'filtering.selected': 'Selected',
        'filtering.no_results': 'No results found',
        'filtering.lists_selected': 'list(s) selected',
        'filtering.clear_selection': 'Clear Selection',
        'filtering.add_selected_lists': 'Add Selected Lists',
        'filtering.adding': 'Adding...',
        'filtering.upload_csv_desc': 'Upload a CSV file containing filter lists. The CSV should have columns: enabled,url,name,id',
        'filtering.click_upload': 'Click to upload CSV file',
        'filtering.drag_drop': 'or drag and drop',
        'filtering.supports_csv': 'Supports .csv and .txt files',
        'filtering.parsing_csv': 'Parsing CSV...',
        'filtering.found_lists': 'Found lists',
        'filtering.selected_import': 'selected for import',
        'filtering.select_all': 'Select All',
        'filtering.upload_different': 'Upload Different File',
        'filtering.import_lists': 'Import List(s)',
        'filtering.client_selector_label': 'Select Client to Manage',
        'filtering.choose_client': 'Choose a Client',
        'filtering.configure_new_client': 'Configure New Client',
        'filtering.new_client_desc': 'This device was detected on your network but not yet configured as a client. Create a client entry to manage its filtering rules.',
        'filtering.client_name': 'Client Name',
        'filtering.ip_address': 'IP Address',
        'filtering.mac_address': 'MAC Address',
        'filtering.create_client': 'Create Client',
        'filtering.blocked_domains': 'Blocked Domains',
        'filtering.blocked_domains_desc': 'Domains strictly blocked for',
        'filtering.allowed_domains': 'Allowed Domains',
        'filtering.allowed_domains_desc': 'Domains allowed for',
        'filtering.no_blocked_domains': 'No blocked domains',
        'filtering.no_allowed_domains': 'No allowed domains',
        'filtering.select_client_msg': 'Select a client to manage their specific rules.',
        'filtering.temporarily_disable': 'Temporarily disable for:',
        'filtering.stay_off': 'Stay Off',
        'filtering.protection_paused': 'Protection paused:',
        'filtering.enable_now': 'Enable Now',
        'filtering.configured_clients': 'Configured Clients',
        'filtering.recognized_devices': 'Recognized Devices (Create New)',
        'filtering.no_clients_found': 'No clients or devices found',
        'filtering.suggested': 'Suggested',
        'filtering.optional': 'Optional',
        'filtering.failed_pause_timer': 'Failed to set pause timer. Please try again.',
        'filtering.failed_update_protection': 'Failed to update protection setting:',
        'filtering.action_failed': 'Action failed:',

        // Forwarding
        'forwarding.title': 'Forwarding & Upstreams',
        'forwarding.subtitle': 'Manage global AdGuard upstream servers and view forwarding zones.',
        'forwarding.adguard_upstreams': 'AdGuard Upstream Servers',
        'forwarding.adguard_upstreams_desc': 'Default DNS servers used for resolving non-local queries.',
        'forwarding.save_changes': 'Save Changes',
        'forwarding.predefined_providers': 'Predefined Providers...',
        'forwarding.ip_or_url': 'IP Address or URL (e.g. 1.1.1.1)',
        'forwarding.upstream_placeholder': 'IP Address or URL (e.g. 1.1.1.1)',
        'forwarding.no_upstreams': 'No upstream servers configured. DNS resolution might fail.',
        'forwarding.save_upstream_error': 'Failed to save upstream servers.',
        'forwarding.fetch_data_error': 'Failed to fetch data.',
        'forwarding.technitium_zones': 'Technitium Zones (Read-Only)',
        'forwarding.technitium_zones_desc': 'These zones are managed via',
        'forwarding.technitium_controls': 'Technitium Controls > Zones & Records',
        'forwarding.domain_zone': 'Domain / Zone',
        'forwarding.type': 'Type',
        'forwarding.target_forwarder': 'Target Forwarder',
        'forwarding.status': 'Status',
        'forwarding.managed_by': 'Managed By',
        'forwarding.ad_domain': 'AD Domain',
        'forwarding.technitium_zone': 'Technitium Zone',
        'forwarding.local': 'Local',
        'forwarding.no_zones': 'No forwarding zones configured.',

        // Services
        'services.title': 'Service Blocking',
        'services.subtitle': 'Block popular applications and configure pause schedules.',
        'services.pause_blocking': 'Pause Service Blocking',
        'services.time_zone': 'Time Zone',
        'services.start_time': 'Pause Start Time',
        'services.end_time': 'Pause End Time',
        'services.days': 'Days of Week',
        'services.save_schedule': 'Save Schedule',
        'services.saving': 'Saving...',
        'services.schedule_saved': 'Schedule saved!',
        'services.blocked_services': 'Blocked Services',
        'services.filter_services': 'Filter services...',
        'services.no_services_found': 'No services found for',

        // DHCP
        'dhcp.title': 'DHCP Server',
        'dhcp.subtitle': 'Manage network address assignments and leases.',
        'dhcp.technitium_leases': 'Technitium Leases',
        'dhcp.adguard_dhcp': 'AdGuard DHCP',
        'dhcp.opnsense_discovery': 'OPNsense Discovery',
        'dhcp.create_scope': 'Create Scope',
        'dhcp.static_lease': 'Static Lease',
        'dhcp.ip_range': 'IP Range',
        'dhcp.gateway': 'Gateway',
        'dhcp.mask': 'Subnet Mask',
        'dhcp.dns_servers': 'DNS Servers',
        'dhcp.lease_time': 'Lease Time',
        'dhcp.active_leases': 'Active Leases',
        'dhcp.available': 'Available',
        'dhcp.hostname': 'Hostname',
        'dhcp.ip': 'IP Address',
        'dhcp.mac': 'MAC Address',
        'dhcp.type': 'Type',
        'dhcp.expires': 'Expires',
        'dhcp.actions': 'Actions',
        'dhcp.unknown': 'Unknown',
        'dhcp.no_leases': 'No leases found matching your search.',
        'dhcp.opnsense_no_leases': 'No leases found in OPNsense.',
        'dhcp.opnsense_not_configured': 'OPNsense is not configured in Settings.',
        'dhcp.add_static': 'Add Static Lease',
        'dhcp.scope_name': 'Scope Name',
        'dhcp.start_ip': 'Starting Address',
        'dhcp.end_ip': 'Ending Address',
        'dhcp.description': 'Description',
        'dhcp.enable_scope': 'Enable Scope',
        'dhcp.disable_scope': 'Disable Scope',
        'dhcp.delete_scope': 'Delete Scope',
        'dhcp.scope_modal_title_create': 'Create New DHCP Scope',
        'dhcp.scope_modal_title_edit': 'Edit Scope: {0}',
        'dhcp.tab_general': 'General',
        'dhcp.tab_dns': 'DNS & Domain',
        'dhcp.tab_network': 'Network & Boot',
        'dhcp.tab_advanced': 'Advanced',
        'dhcp.ping_check': 'Ping Check',
        'dhcp.enable_ping_check': 'Enable Ping Check',
        'dhcp.timeout': 'Timeout (ms)',
        'dhcp.retries': 'Retries',
        'dhcp.domain_name': 'Domain Name',
        'dhcp.dns_updates': 'DNS Updates',
        'dhcp.enable_dns_updates': 'Enable DNS Updates',
        'dhcp.overwrite_records': 'Overwrite Existing A Records',
        'dhcp.ntp_servers': 'NTP Servers',
        'dhcp.boot_file': 'Boot File Name',
        'dhcp.next_server': 'Next Server (TFTP)',
        'dhcp.reserved_only': 'Allow Only Reserved Leases',
        'dhcp.block_macs': 'Block Locally Administered MACs',
        'dhcp.ignore_client_id': 'Ignore Client Identifier',
        'dhcp.delete_scope_confirm': 'Are you sure you want to delete scope "{0}"?',
        'dhcp.delete_lease_confirm': 'Remove static lease for {0}?',
        'dhcp.offer_delay': 'Offer Delay (ms)',
        'dhcp.custom_dns': 'Custom DNS Server IPs',
        'dhcp.create_first_scope': 'Create First Scope',
        'dhcp.create_first_scope_desc': 'Define a subnet range to start serving IP addresses.',
        'dhcp.adguard_status': 'AdGuard DHCP Status',
        'dhcp.server_disabled': 'Server is disabled',
        'dhcp.enable_dhcp_desc': 'The DHCP server must be enabled for AdGuard to manage your network addresses.',
        'dhcp.sync_dns': 'Sync to Technitium DNS',
        'dhcp.no_description': 'No description',
        'dhcp.scope_name_placeholder': "Currently 'Default' is standard",
        'dhcp.scope_name_help': 'Unique name for this scope.',
        'dhcp.lease_time_help': '86400 = 1 day',
        'dhcp.offer_delay_help': 'Delay before sending DHCPOFFER.',
        'dhcp.ping_check_help': 'Check if IP is in use before assigning.',
        'dhcp.domain_name_help': 'Domain name assigned to clients (Option 15).',
        'dhcp.dns_updates_help': 'Automatically update Forward/Reverse DNS entries.',
        'dhcp.overwrite_records_help': 'Allow overwriting existing DNS A records.',
        'dhcp.dns_servers_help': "Leave empty to use this servers own IP address.",
        'dhcp.dns_servers_placeholder': 'e.g. 1.1.1.1 (comma separated)',
        'dhcp.dns_servers_input_help': 'Option 6',
        'dhcp.ntp_servers_help': 'Option 42',
        'dhcp.boot_file_help': 'Option 67',
        'dhcp.next_server_help': 'Option 66 / siaddr',
        'dhcp.reserved_only_help': 'Block dynamic allocation for unknown clients.',
        'dhcp.block_macs_help': 'Reject randomized MAC addresses.',
        'dhcp.ignore_client_id_help': 'Use MAC address as identifier instead of Option 61.',

        // Clients
        'clients.title': 'Client Management',
        'clients.subtitle': 'Configure DNS policies and protection settings per device.',
        'clients.add_client': 'Add Client',
        'clients.search_placeholder': 'Search by name or IP/MAC address...',
        'clients.failed_load': 'Failed to load clients',
        'clients.no_clients': 'No clients found',
        'clients.edit_client': 'Edit Client',
        'clients.add_new_client': 'Add New Client',
        'clients.basic_info': 'Basic Information',
        'clients.client_name': 'Client Name',
        'clients.identifiers': 'Identifiers (IP, MAC, CIDR)',
        'clients.tags': 'Tags',
        'clients.protection_settings': 'Protection Settings',
        'clients.global_settings': 'Global Settings',
        'clients.use_global': 'Inherit from global rules',
        'clients.dns_filtering': 'DNS Filtering',
        'clients.safe_browsing': 'Safe Browsing',
        'clients.parental_control': 'Parental Control',
        'clients.safe_search': 'Safe Search',
        'clients.whitelist': 'Whitelist',
        'clients.whitelist_desc': 'Always allow these domains',
        'clients.no_whitelist': 'No domains in whitelist',
        'clients.create_first': 'Create your first rule',
        'clients.blocklist': 'Blocklist',
        'clients.blocklist_desc': 'Always block these domains',
        'clients.no_blocklist': 'No domains in blocklist',
        'clients.blocked_services': 'Blocked Services',
        'clients.blocked_services_desc': 'Block specific applications for this client',
        'clients.use_global_blocked': 'Use Global Blocked Services',
        'clients.use_global_blocked_desc': 'Inherit blocked services from global settings',
        'clients.block_all': 'Block All',
        'clients.unblock_all': 'Unblock All',
        'clients.delete_client': 'Delete Client',
        'clients.delete_confirm': 'Are you sure you want to delete this client?',

        // Logs
        'logs.title': 'Query Log',
        'logs.subtitle': 'Real-time DNS query log and analysis.',
        'logs.clear_logs': 'Clear Logs',
        'logs.clear_confirm': 'Are you sure you want to clear the query log?',
        'logs.search_placeholder': 'Search domains, clients, or IPs...',
        'logs.all_queries': 'All Queries',
        'logs.blocked': 'Blocked',
        'logs.blocked_services': 'Blocked Services',
        'logs.blocked_threats': 'Blocked Threats',
        'logs.blocked_parental': 'Blocked Parental',
        'logs.processed': 'Processed',
        'logs.filtered': 'Filtered',
        'logs.rewritten': 'Rewritten',
        'logs.safe_search': 'Safe Search',
        'logs.time': 'Time',
        'logs.status': 'Status',
        'logs.client': 'Client',
        'logs.domain': 'Domain',
        'logs.answer_upstream': 'Answer / Upstream',
        'logs.no_logs': 'No logs found matching your criteria.',
        'logs.load_more': 'Load More Logs',
        'logs.client_details': 'Client Details',
        'logs.ip_address': 'IP Address',
        'logs.hostname': 'Hostname',
        'logs.proto': 'Proto',
        'logs.response_info': 'Response Info',
        'logs.whitelist_global': 'Whitelist Global',
        'logs.block_global': 'Block Global',
        'logs.elapsed': 'Elapsed',
        'logs.upstream': 'Upstream',
        'logs.client_operations': 'Client Operations',
        'logs.unconfigured_client': 'Unconfigured Client',
        'logs.no_client_ip': 'No client IP found',
        'logs.create_client': 'Create Client',
        'logs.create_client_desc': 'Create a new client for this IP to manage specific rules.',
        'logs.detected_hostname': 'Detected Hostname',
        'logs.select_client': 'Select Client',
        'logs.block_client': 'Block Client',
        'logs.whitelist_client': 'Whitelist Client',
        'logs.question': 'Question',
        'logs.matched_rules': 'Matched Rules',
        'logs.list_id': 'List ID',
        'logs.answer': 'Answer',
        'logs.type': 'Type',
        'logs.value': 'Value',
        'logs.ttl': 'TTL',
        'logs.view_json': 'View Raw JSON',

        // Zones
        'zones.title': 'DNS Zones',
        'zones.subtitle': 'Manage DNS zones and Active Directory domain forwarding.',
        'zones.search_placeholder': 'Search zones, IPs...',
        'zones.reset_cache': 'Reset Cache',
        'zones.refresh': 'Refresh Zones',
        'zones.add_zone': 'Add Zone',
        'zones.error': 'Error',
        'zones.zone_domain': 'Zone / Domain',
        'zones.type': 'Type',
        'zones.target': 'Target',
        'zones.status': 'Status',
        'zones.actions': 'Actions',
        'zones.active_directory': 'Active Directory',
        'zones.reverse_dns': 'Reverse DNS',
        'zones.primary': 'Primary',
        'zones.internal': 'Internal',
        'zones.active': 'Active',
        'zones.pending': 'Pending',
        'zones.delete_zone_confirm': 'Delete zone "{0}"?\n\nThis will:\n• Delete the zone from Technitium\n• Remove the forwarding rule from AdGuard',
        'zones.delete_ad_confirm': 'Delete AD forwarding for "{0}"?\n\nThis will remove the forwarding rule from AdGuard.',
        'zones.no_zones_match': 'No zones match your search.',
        'zones.no_zones_configured': 'No zones configured. Click "Add Zone" to get started.',
        'zones.loading': 'Loading zones...',
        'zones.add_dns_zone': 'Add DNS Zone',
        'zones.custom_zone': 'Custom Zone',
        'zones.custom_zone_desc': 'Create zone in Technitium (Primary or Conditional)',
        'zones.ad_domain': 'Active Directory',
        'zones.ad_domain_desc': 'Forward to existing DC DNS servers',
        'zones.reverse_dns_desc': 'PTR Lookup Helper (in-addr.arpa)',
        'zones.ad_domain_name': 'AD Domain Name',
        'zones.subnet': 'Subnet (e.g. 192.168.1.0)',
        'zones.zone_name': 'Zone Name',
        'zones.will_create_zone': 'Will create zone: ',
        'zones.dc_ips': 'Domain Controller IPs',
        'zones.dc_ips_desc': 'Comma-separated list of DC IP addresses with DNS role',
        'zones.zone_type': 'Zone Type',
        'zones.upstream_provider': 'Upstream Provider',
        'zones.select_provider': 'Select a provider...',
        'zones.forwarder_ip': 'Forwarder IP',
        'zones.protocol': 'Protocol',
        'zones.forwarder_desc': 'DNS server to forward queries to when records are not found locally',
        'zones.ad_mode_desc': 'Active Directory Mode:',
        'zones.custom_mode_desc': 'Custom Zone Mode:',
        'zones.conditional_forwarder_desc': 'Local records will be resolved, unknown records forwarded to ',
        'zones.manual_records_desc': 'You can add A, CNAME, TXT records manually.',
        'zones.forwarding_notice': 'AdGuard forwards {0} to Technitium.',
        'zones.creating': 'Creating...',
        'zones.add_ad_domain': 'Add AD Domain',
        'zones.create_zone': 'Create Zone',
        'zones.cache_cleared': 'DNS Cache cleared successfully!',
        'zones.cache_clear_error': 'Error clearing cache',
        'zones.cache_clear_confirm': 'Are you sure you want to clear the AdGuard DNS cache? This can help resolve DNS issues but may temporarily slow down initial queries.',
        'zones.enter_dc_ip': 'Please enter at least one Domain Controller IP',
        'zones.enter_forwarder_ip': 'Please enter a Forwarder IP for Conditional Forwarder zone',
        'zones.failed_create': 'Failed to create zone',
        'zones.failed_delete': 'Failed to delete zone',
        'zones.technitium_docker': 'Technitium (docker)',

        // Profiles
        'profiles.active_now': 'Active Now',
        'profiles.inactive': 'Inactive',
        'profiles.activate': 'Activate',
        'profiles.deactivate': 'Deactivate',
        'profiles.edit': 'Edit',
        'profiles.delete': 'Delete',
        'profiles.create_profile': 'Create Profile',
        'profiles.name': 'Profile Name',
        'profiles.description': 'Description',
        'profiles.icon': 'Icon',
        'profiles.color': 'Color',
        'profiles.blocked_services': 'Blocked Services',
        'profiles.schedule': 'Schedule',
        'profiles.time_zone': 'Time Zone',
        'profiles.start_time': 'Start Time',
        'profiles.end_time': 'End Time',
        'profiles.days': 'Days',
        'profiles.mon': 'Mon',
        'profiles.tue': 'Tue',
        'profiles.wed': 'Wed',
        'profiles.thu': 'Thu',
        'profiles.fri': 'Fri',
        'profiles.sat': 'Sat',
        'profiles.sun': 'Sun',
        'profiles.save': 'Save Profile',
        'profiles.cancel': 'Cancel',
        'profiles.no_profiles': 'No profiles configured.',
        'profiles.create_first': 'Create your first profile to get started.',
        'profiles.delete_confirm': 'Are you sure you want to delete profile "{0}"?',
        'profiles.applied': 'Profile applied successfully!',
        'profiles.apply_error': 'Failed to apply profile.',
        'profiles.deactivated': 'Profile deactivated.',
        'profiles.deactivate_error': 'Failed to deactivate profile.',
        'profiles.profile_children': 'Children',
        'profiles.profile_work': 'Work',
        'profiles.profile_weekend': 'Weekend',
        'profiles.profile_night': 'Night',
        'profiles.profile_custom': 'Custom',

        // Common
        'common.save_changes': 'Save Changes',
        'settings.running_on': 'Running on',
        'common.error': 'An error occurred. Please try again.',
        'common.cancel': 'Cancel',
        'common.add': 'Add',
        'common.save': 'Save',
        'common.delete': 'Delete',
        'common.retry': 'Retry',
        'common.loading': 'Loading...',
        'common.optional': 'Optional',
        'common.all': 'All',
        'common.edit': 'Edit',
        'common.refresh': 'Refresh',

        // Shared UI components
        'ui.dialog': 'Dialog',
        'ui.close_dialog': 'Close dialog',
        'ui.confirm': 'Confirm',
        'ui.type_to_confirm': 'Type "{0}" to confirm',
        'ui.text_mismatch': 'The text does not match.',
        'ui.dismiss_notification': 'Dismiss notification',
        'ui.nothing_to_show': 'Nothing to show',

        // Login
        'login.welcome': 'Welcome Back',
        'login.subtitle': 'Sign in to manage your DNS server',
        'login.username': 'Username',
        'login.username_placeholder': 'Enter your username',
        'login.password': 'Password',
        'login.password_placeholder': 'Enter your password',
        'login.sign_in': 'Sign In',
        'login.signing_in': 'Signing in...',
        'login.invalid_credentials': 'Invalid username or password',
        'login.failed': 'An error occurred during login',
        'login.auth_disabled_title': 'Authentication Disabled',
        'login.auth_disabled_desc': 'Signing you in automatically...',

        // Advanced access
        'advanced.title': 'Advanced Access',
        'advanced.subtitle': 'Direct access to underlying DNS service interfaces. Use with caution.',
        'advanced.adguard': 'AdGuard Home',
        'advanced.technitium': 'Technitium DNS',

        // Cloudflare
        'cloudflare.title': 'Cloudflare DNS',
        'cloudflare.subtitle': 'Manage zones, DNS records and dynamic DNS',
        'cloudflare.loading_config': 'Loading Cloudflare configuration...',
        'cloudflare.fetch_zones_failed': 'Failed to fetch zones',
        'cloudflare.fetch_records_failed': 'Failed to fetch records',
        'cloudflare.fetch_dyndns_failed': 'Failed to fetch DynDNS entries',
        'cloudflare.copied_to_clipboard': '{0} copied to clipboard',
        'cloudflare.copy_failed': 'Could not copy to the clipboard',
        'cloudflare.delete_zone_title': 'Delete zone {0}?',
        'cloudflare.delete_zone_message_1': 'This removes',
        'cloudflare.delete_zone_message_2': 'and all of its DNS records from Cloudflare. This action cannot be undone.',
        'cloudflare.delete_zone': 'Delete zone',
        'cloudflare.type_zone_to_confirm': 'Type "{0}" to confirm deletion',
        'cloudflare.zone_deleted': 'Zone "{0}" deleted',
        'cloudflare.delete_zone_failed': 'Failed to delete zone',
        'cloudflare.delete_record_title': 'Delete DNS record?',
        'cloudflare.delete_record_message_1': 'The {0} record',
        'cloudflare.delete_record_message_2': 'will be removed from Cloudflare.',
        'cloudflare.delete_record': 'Delete record',
        'cloudflare.record_deleted': 'Record deleted',
        'cloudflare.delete_record_failed': 'Failed to delete record',
        'cloudflare.proxy_enabled': 'Proxy enabled',
        'cloudflare.proxy_disabled': 'Proxy disabled',
        'cloudflare.proxy_update_failed': 'Failed to update proxy setting',
        'cloudflare.zone': 'Zone',
        'cloudflare.status': 'Status',
        'cloudflare.plan': 'Plan',
        'cloudflare.nameservers': 'Nameservers',
        'cloudflare.actions': 'Actions',
        'cloudflare.name': 'Name',
        'cloudflare.type': 'Type',
        'cloudflare.content': 'Content',
        'cloudflare.ttl': 'TTL',
        'cloudflare.proxy': 'Proxy',
        'cloudflare.open_in_dashboard': 'Open {0} in the Cloudflare dashboard',
        'cloudflare.manage': 'Manage',
        'cloudflare.copy_content': 'Copy content',
        'cloudflare.ttl_seconds': '{0} seconds',
        'cloudflare.proxy_on_hint': 'Proxied through Cloudflare - click for DNS only',
        'cloudflare.proxy_off_hint': 'DNS only - click to proxy through Cloudflare',
        'cloudflare.proxied': 'Proxied',
        'cloudflare.dns_only': 'DNS only',
        'cloudflare.not_configured_title': 'Cloudflare is not configured',
        'cloudflare.not_configured_desc': 'Add a Cloudflare API token or global API key in Settings to manage zones, DNS records and dynamic DNS from this dashboard.',
        'cloudflare.open_settings': 'Open settings',
        'cloudflare.tab_zones': 'Zones',
        'cloudflare.search_dyndns': 'Search DynDNS entries...',
        'cloudflare.search_records': 'Search records...',
        'cloudflare.search_zones': 'Search zones...',
        'cloudflare.back_to_zones': 'Back to zones',
        'cloudflare.add_record_hint': 'Add a DNS record',
        'cloudflare.zone_not_found_cf': 'Zone not found in Cloudflare',
        'cloudflare.add_record': 'Add record',
        'cloudflare.zone_not_in_account': 'This zone is not part of the configured Cloudflare account. It cannot be managed from here.',
        'cloudflare.record_count': '{0} of {1} records',
        'cloudflare.no_records': 'No records in this zone yet. Add one to get started.',
        'cloudflare.no_records_filtered': 'No records match the current filter.',
        'cloudflare.no_zones_search': 'No zones match your search.',
        'cloudflare.no_zones': 'No zones found in your Cloudflare account.',
        'cloudflare.zone_not_managed': 'This zone is not managed by the configured Cloudflare account',
        'cloudflare.record_updated': 'Record updated',
        'cloudflare.record_created': 'Record created',
        'cloudflare.save_record_failed': 'Failed to save record',
        'cloudflare.modal_title_edit': 'Edit Cloudflare record',
        'cloudflare.modal_title_add': 'Add Cloudflare record',
        'cloudflare.update_record': 'Update record',
        'cloudflare.create_record': 'Create record',
        'cloudflare.content_ipv4': 'Content (IPv4)',
        'cloudflare.content_ipv6': 'Content (IPv6)',
        'cloudflare.content_target': 'Content (target hostname)',
        'cloudflare.content_text': 'Content (text)',
        'cloudflare.content_mail': 'Content (mail server hostname)',
        'cloudflare.use_at_for_root': '(use @ for root)',
        'cloudflare.name_placeholder': '@ or subdomain',
        'cloudflare.full_name': 'Full name:',
        'cloudflare.priority': 'Priority',
        'cloudflare.weight': 'Weight',
        'cloudflare.port': 'Port',
        'cloudflare.target_hostname': 'Target (hostname)',
        'cloudflare.example_sip': 'e.g. sip.example.com',
        'cloudflare.proxied_checkbox': 'Proxied through Cloudflare (orange cloud)',
        'cloudflare.ttl_auto': 'Auto',
        'cloudflare.ttl_1_minute': '1 minute',
        'cloudflare.ttl_5_minutes': '5 minutes',
        'cloudflare.ttl_30_minutes': '30 minutes',
        'cloudflare.ttl_1_hour': '1 hour',
        'cloudflare.ttl_1_day': '1 day',
        'cloudflare.err_ipv4_required': 'IPv4 address is required.',
        'cloudflare.err_ipv4_invalid': 'Enter a valid IPv4 address, e.g. 192.0.2.1.',
        'cloudflare.err_ipv6_required': 'IPv6 address is required.',
        'cloudflare.err_ipv6_invalid': 'Enter a valid IPv6 address (it must contain ":").',
        'cloudflare.err_target_required': 'Target hostname is required.',
        'cloudflare.err_mail_required': 'Mail server hostname is required.',
        'cloudflare.err_priority_range': 'Priority must be between 0 and 65535.',
        'cloudflare.err_port_range': 'Port must be between 1 and 65535.',
        'cloudflare.dyndns_updated': '{0} updated to {1}',
        'cloudflare.current_public_ip': 'the current public IP',
        'cloudflare.dyndns_already': '{0} already points to {1}',
        'cloudflare.dyndns_checked_no_ip': '{0} checked - no public IP detected',
        'cloudflare.dyndns_check_failed': 'DynDNS check failed',
        'cloudflare.dyndns_enabled': '{0} enabled',
        'cloudflare.dyndns_disabled': '{0} disabled',
        'cloudflare.dyndns_update_failed': 'Failed to update DynDNS entry',
        'cloudflare.delete_dyndns_title': 'Delete DynDNS entry?',
        'cloudflare.delete_dyndns_message_1': 'The dynamic DNS updates for',
        'cloudflare.delete_dyndns_message_2': 'will stop. The Cloudflare record itself is not deleted.',
        'cloudflare.delete_entry': 'Delete entry',
        'cloudflare.dyndns_deleted': 'DynDNS entry deleted',
        'cloudflare.dyndns_delete_failed': 'Failed to delete DynDNS entry',
        'cloudflare.hostname': 'Hostname',
        'cloudflare.interval': 'Interval',
        'cloudflare.last_ip': 'Last IP',
        'cloudflare.last_checked': 'Last checked',
        'cloudflare.enabled': 'Enabled',
        'cloudflare.never_checked': 'Never checked',
        'cloudflare.status_error': 'Error',
        'cloudflare.status_pending': 'Pending',
        'cloudflare.disable_host': 'Disable {0}',
        'cloudflare.enable_host': 'Enable {0}',
        'cloudflare.check_now': 'Check now',
        'cloudflare.no_dyndns_search': 'No DynDNS entries match your search.',
        'cloudflare.no_dyndns': 'No DynDNS entries yet.',
        'cloudflare.no_dyndns_desc': 'DynDNS entries are created from a zone\'s record dialog: open a zone, add or edit an A/AAAA record and enable "Use DynDNS".',
        'cloudflare.open_zones': 'Open zones',
        'cloudflare.time_never': 'never',
        'cloudflare.time_seconds_ago': '{0}s ago',
        'cloudflare.time_minutes_ago': '{0} min ago',
        'cloudflare.time_hours_ago': '{0} h ago',
        'cloudflare.time_days_ago': '{0} d ago',
        'cloudflare.settings_loading': 'Loading Cloudflare settings...',
        'cloudflare.load_settings_failed': 'Failed to load Cloudflare config',
        'cloudflare.settings_saved': 'Cloudflare configuration saved',
        'cloudflare.settings_save_failed': 'Failed to save Cloudflare configuration',
        'cloudflare.server_error': 'Server error',
        'cloudflare.connect_success': 'Connected to Cloudflare successfully',
        'cloudflare.connect_failed': 'Connection failed',
        'cloudflare.connect_failed_detail': 'Connection failed: {0}',
        'cloudflare.request_failed': 'Request failed',
        'cloudflare.request_failed_http': 'Request failed (HTTP {0})',
        'cloudflare.remove_title': 'Remove Cloudflare credentials?',
        'cloudflare.remove_message': 'The stored API token and API key will be deleted from the server. Zones and DNS records in Cloudflare are not changed.',
        'cloudflare.remove_credentials': 'Remove credentials',
        'cloudflare.remove_failed': 'Failed to remove credentials',
        'cloudflare.credentials_removed': 'Cloudflare credentials removed',
        'cloudflare.token_placeholder_stored': '•••••• (stored – leave empty to keep)',
        'cloudflare.token_placeholder': 'Your Cloudflare Zone API Token',
        'cloudflare.key_placeholder_stored': '•••••• (stored – leave empty to keep)',
        'cloudflare.key_placeholder': 'Your Cloudflare Global API Key',
        'cloudflare.integration_title': 'Cloudflare DNS Integration',
        'cloudflare.stored_token': 'Zone API token stored server-side',
        'cloudflare.stored_key': 'Global API key stored server-side',
        'cloudflare.no_credentials': 'No credentials stored',
        'cloudflare.configured': 'Configured',
        'cloudflare.not_configured': 'Not configured',
        'cloudflare.settings_desc': 'Configure Cloudflare to push DNS zones directly from this dashboard. You can use either a Zone API Token (recommended) or a Global API Key.',
        'cloudflare.zone_api_token': 'Zone API Token',
        'cloudflare.global_api_key': 'Global API Key',
        'cloudflare.email': 'Cloudflare Email',
        'cloudflare.email_placeholder': 'your-email@example.com',
        'cloudflare.create_token_prefix': 'Create a token at',
        'cloudflare.cloudflare_api_tokens': 'Cloudflare API Tokens',
        'cloudflare.create_token_mid': 'with',
        'cloudflare.create_token_and': 'and',
        'cloudflare.create_token_suffix': 'permissions.',
        'cloudflare.find_api_key': 'Find your API key in Cloudflare Dashboard → Profile → API Tokens → Global API Key.',
        'cloudflare.testing': 'Testing...',
        'cloudflare.test_connection': 'Test Connection',
        'cloudflare.delete_credentials_hint': 'Delete the stored Cloudflare API credentials',
        'cloudflare.removing': 'Removing...',
        'cloudflare.saving': 'Saving...',
        'cloudflare.save_config': 'Save Cloudflare Config',
        'cloudflare.credentials_note': 'Credentials are stored server-side in the data volume. They are never sent to the browser and never appear in URLs or logs.',

        // Zone detail
        'zone_detail.subtitle': 'Manage DNS records',
        'zone_detail.back_to_zones': 'Back to zones',
        'zone_detail.search_placeholder': 'Search records, IPs...',
        'zone_detail.refresh_records': 'Refresh records',
        'zone_detail.add_record': 'Add Record',
        'zone_detail.delete_record_title': 'Delete {0} record?',
        'zone_detail.delete_record_message_cf': 'Delete {0} record for {1}? It will also be removed from Cloudflare.',
        'zone_detail.delete_record_message': 'Delete {0} record for {1}?',
        'zone_detail.delete_record': 'Delete record',
        'zone_detail.delete_record_failed': 'Failed to delete record',
        'zone_detail.record_updated': 'Record updated in Technitium',
        'zone_detail.record_added': 'Record added to Technitium',
        'zone_detail.cf_sync_failed': 'Saved in Technitium, but Cloudflare sync failed: {0}',
        'zone_detail.cf_sync_failed_delete': 'Deleted in Technitium, but Cloudflare sync failed: {0}',
        'zone_detail.record_deleted': '{0} record for {1} deleted',
        'zone_detail.update_original_delete_failed': 'Failed to update record: Could not delete original record',
        'zone_detail.no_public_ip_error': 'No public IP entered for Cloudflare - record was not pushed',
        'zone_detail.unknown_cf_error': 'Unknown Cloudflare error',
        'zone_detail.fetch_records_failed': 'Failed to fetch records',
        'zone_detail.add_record_failed': 'Failed to add record',
        'zone_detail.error_generic': 'An error occurred',
        'zone_detail.request_failed': 'Request failed (HTTP {0})',
        'zone_detail.cf_content_tooltip': 'Cloudflare content: {0}',
        'zone_detail.cf_content_tooltip_proxied': 'Cloudflare content: {0} (proxied)',
        'zone_detail.dyndns_tooltip': 'DynDNS - last IP: {0}',
        'zone_detail.dyndns_last_error': 'Last error: {0}',
        'zone_detail.unknown': 'unknown',
        'zone_detail.col_name': 'Name',
        'zone_detail.col_type': 'Type',
        'zone_detail.col_value': 'Value',
        'zone_detail.col_ttl': 'TTL',
        'zone_detail.col_cloudflare': 'Cloudflare',
        'zone_detail.col_actions': 'Actions',
        'zone_detail.internal_only': 'Internal only',
        'zone_detail.synced': 'Synced',
        'zone_detail.no_records_search': 'No records match your search.',
        'zone_detail.no_records': 'No records in this zone. Click "Add Record" to get started.',
        'zone_detail.modal_title_edit': 'Edit DNS Record',
        'zone_detail.modal_title_add': 'Add DNS Record',
        'zone_detail.enter_public_ip_first': 'Enter a public IP for Cloudflare first',
        'zone_detail.technitium_internal': 'Technitium (Internal)',
        'zone_detail.last_ip_octet': 'Last IP octet',
        'zone_detail.name_subdomain': 'Name (subdomain)',
        'zone_detail.last_ip_octet_placeholder': 'e.g. 50',
        'zone_detail.name_placeholder': '@ for root, or subdomain',
        'zone_detail.type': 'Type',
        'zone_detail.ip_address': 'IP Address',
        'zone_detail.target': 'Target',
        'zone_detail.mail_server': 'Mail Server',
        'zone_detail.text_value': 'Text Value',
        'zone_detail.target_host': 'Target Host',
        'zone_detail.value': 'Value',
        'zone_detail.priority': 'Priority',
        'zone_detail.weight': 'Weight',
        'zone_detail.port': 'Port',
        'zone_detail.ttl_seconds': 'TTL (seconds)',
        'zone_detail.sync_to_cloudflare': 'Sync to Cloudflare',
        'zone_detail.use_dyndns': 'Use DynDNS (auto-detect public {0})',
        'zone_detail.check_interval': 'Check interval',
        'zone_detail.check_interval_hint': 'The public IP will be checked in this interval and the Cloudflare record will be updated automatically when it changes.',
        'zone_detail.every_1_minute': 'Every 1 minute',
        'zone_detail.every_5_minutes': 'Every 5 minutes',
        'zone_detail.every_15_minutes': 'Every 15 minutes',
        'zone_detail.every_30_minutes': 'Every 30 minutes',
        'zone_detail.every_hour': 'Every hour',
        'zone_detail.public_ipv4': 'Public IPv4',
        'zone_detail.public_ipv6': 'Public IPv6',
        'zone_detail.target_hostname': 'Target Hostname',
        'zone_detail.txt_value': 'TXT Value',
        'zone_detail.caa_value': 'CAA Value',
        'zone_detail.ptr_target': 'PTR Target',
        'zone_detail.cf_value_label': '{0} for Cloudflare',
        'zone_detail.cf_value_hint': 'This value will be used for the record in Cloudflare (different from Technitium internal value).',
        'zone_detail.requires_public_ip': 'Public IP for Cloudflare – your internal IP is never pushed. Enter a public IP to enable saving.',
        'zone_detail.example_ipv4': 'e.g. 203.0.113.10',
        'zone_detail.example_ipv6': 'e.g. 2001:db8::1',
        'zone_detail.example_target': 'e.g. target.example.com',
        'zone_detail.example_mail': 'e.g. mail.example.com',
        'zone_detail.example_txt': 'e.g. v=spf1 include:_spf.google.com ~all',
        'zone_detail.example_ns': 'e.g. ns1.cloudflare.com',
        'zone_detail.example_caa': 'e.g. 0 issue "letsencrypt.org"',
        'zone_detail.example_ptr': 'e.g. hostname.example.com',
        // Diagnosis
        'diagnose.title': "Why doesn't this work?",
        'diagnose.subtitle': 'Trace a domain through filtering, forwarding and upstream servers.',
        'diagnose.form.domain': 'Domain',
        'diagnose.form.domain_placeholder': 'example.com',
        'diagnose.form.device': 'Device (optional)',
        'diagnose.form.device_placeholder': 'All devices',
        'diagnose.form.device_hint': 'Leave empty to check all devices.',
        'diagnose.form.type': 'Record type',
        'diagnose.device_detail.dhcp': 'DHCP lease',
        'diagnose.device_detail.auto': 'Discovered client',
        'diagnose.device_detail.client': 'AdGuard client',
        'diagnose.device_detail.client_id': 'AdGuard ClientID',
        'diagnose.form.submit': 'Diagnose',
        'diagnose.form.running': 'Diagnosing…',
        'diagnose.invalid_domain': 'Please enter a valid domain.',
        'diagnose.invalid_client': 'Please choose a valid device.',
        'diagnose.invalid_type': 'Please choose a supported record type.',
        'diagnose.failed': 'The diagnosis failed. Please try again.',
        'diagnose.loading': 'Collecting data…',
        'diagnose.verdict.blocked': 'Blocked by a filter',
        'diagnose.verdict.blocked_desc': 'AdGuard Home blocked this request before it reached the internet.',
        'diagnose.verdict.blocked_cname_desc': 'The domain itself is allowed, but it points to a blocked domain. AdGuard Home therefore discards the answer.',
        'diagnose.verdict.rewritten': 'Answered by a rewrite',
        'diagnose.verdict.rewritten_desc': 'A DNS rewrite answers this domain locally instead of asking an upstream.',
        'diagnose.verdict.safesearch': 'SafeSearch is enforced',
        'diagnose.verdict.safesearch_desc': 'Search engines return filtered results because SafeSearch is active.',
        'diagnose.verdict.upstream_blocked': 'Blocked by the upstream',
        'diagnose.verdict.upstream_blocked_desc': 'The upstream answered with 0.0.0.0 or ::, which usually means it blocked the domain.',
        'diagnose.verdict.nxdomain': 'This domain does not exist',
        'diagnose.verdict.nxdomain_desc': 'The upstream returned NXDOMAIN. Check the spelling or the DNS records.',
        'diagnose.verdict.no_data': 'No records of this type',
        'diagnose.verdict.no_data_desc': 'The domain exists but has no records for the requested type.',
        'diagnose.verdict.resolve_failed': 'The query failed',
        'diagnose.verdict.resolve_failed_desc': 'No upstream could answer the query. Check the upstream servers and your network.',
        'diagnose.verdict.ok': 'DNS is working',
        'diagnose.verdict.ok_desc': 'The name resolves normally – DNS is not the cause of the problem.',
        'diagnose.verdict.unknown': 'Not enough information',
        'diagnose.verdict.unknown_desc': 'Some data could not be collected, so no reliable verdict is possible.',
        'diagnose.warning.title': 'Warnings',
        'diagnose.warning.protection_paused': 'DNS protection is paused, so filters are not applied right now.',
        'diagnose.warning.filtering_disabled': 'Filtering is disabled globally.',
        'diagnose.warning.client_filtering_disabled': 'Filtering is disabled for this device.',
        'diagnose.warning.client_not_supported': 'This AdGuard version cannot check a single device (v0.107.58 or newer is required).',
        'diagnose.warning.zone_not_forwarded': 'A Technitium zone matches this domain, but the selected upstream does not point to Technitium.',
        'diagnose.warning.zone_disabled': 'The matching Technitium zone is disabled.',
        'diagnose.warning.adguard_unavailable': 'AdGuard Home could not be reached.',
        'diagnose.warning.filtering_unavailable': 'The AdGuard filter status could not be loaded.',
        'diagnose.warning.dns_config_unavailable': 'The AdGuard DNS configuration could not be loaded.',
        'diagnose.warning.clients_unavailable': 'The AdGuard client list could not be loaded.',
        'diagnose.warning.dhcp_unavailable': 'The AdGuard DHCP status could not be loaded.',
        'diagnose.warning.technitium_unavailable': 'Technitium could not be reached.',
        'diagnose.warning.technitium_leases_unavailable': 'The Technitium DHCP leases could not be loaded.',
        'diagnose.warning.filter_check_unavailable': "AdGuard's filter check is not available.",
        'diagnose.warning.cname_check_unavailable': 'CNAME targets could not be checked.',
        'diagnose.warning.querylog_unavailable': 'The query log could not be loaded.',
        'diagnose.warning.answer_unavailable': 'No upstream answer could be fetched.',
        'diagnose.step1_title': '1. Decision',
        'diagnose.step1_desc': 'What AdGuard Home decided for this domain.',
        'diagnose.step2_title': '2. Route',
        'diagnose.step2_desc': 'Which upstream is asked to resolve the domain.',
        'diagnose.step3_title': '3. Answer',
        'diagnose.step3_desc': 'The real response from the upstream server.',
        'diagnose.reason': 'Reason',
        'diagnose.matched_rule': 'Matched rule',
        'diagnose.list': 'Filter list',
        'diagnose.list_number': 'List #{0}',
        'diagnose.service': 'Blocked service',
        'diagnose.rewrite_target': 'Rewrite target',
        'diagnose.custom_rules': 'Custom rules',
        'diagnose.blocked_cname': 'Blocked CNAME target',
        'diagnose.upstreams': 'Upstreams',
        'diagnose.no_upstreams': 'No upstream is configured for this domain.',
        'diagnose.rule_source': 'Rule source',
        'diagnose.source.client': 'Device-specific',
        'diagnose.source.global': 'Global',
        'diagnose.via_technitium': 'via Technitium',
        'diagnose.direct': 'direct',
        'diagnose.zone': 'Technitium zone',
        'diagnose.no_zone': 'No matching zone',
        'diagnose.zone_disabled': 'disabled',
        'diagnose.rcode': 'Response code',
        'diagnose.records': 'Records',
        'diagnose.no_records': 'No records',
        'diagnose.answer_server': 'Answered by',
        'diagnose.answer_time': 'Response time',
        'diagnose.answer_error': 'The upstream query failed: {0}',
        'diagnose.not_queried': 'No upstream was queried (for example because a rewrite answers the domain).',
        'diagnose.filter_unavailable': 'The filter check is not available.',
        'diagnose.no_filter_rule': 'No blocking rule matched.',
        'diagnose.recent_title': 'Recent queries',
        'diagnose.recent_desc': 'The latest query log entries for exactly this domain.',
        'diagnose.recent_empty_title': 'No recent queries',
        'diagnose.recent_empty_desc': 'If a device was chosen and nothing is logged, it may use another DNS server or cached the answer.',
        'diagnose.table.time': 'Time',
        'diagnose.table.client': 'Client',
        'diagnose.table.reason': 'Reason',
        'diagnose.table.upstream': 'Upstream',
        'diagnose.table.duration': 'Duration',
        'diagnose.unblock_title': 'Unblock this domain',
        'diagnose.unblock_scope': 'Scope',
        'diagnose.scope_everyone': 'Everyone',
        'diagnose.scope_device': 'This device',
        'diagnose.unblock_duration': 'Duration',
        'diagnose.duration_1h': '1 hour',
        'diagnose.duration_permanent': 'Permanently',
        'diagnose.unblock_submit': 'Unblock',
        'diagnose.unblock_working': 'Unblocking…',
        'diagnose.unblock_success': 'The domain has been unblocked.',
        'diagnose.unblock_permanent': 'This exception already exists permanently.',
        'diagnose.unblock_failed': 'Unblocking failed.',
        'diagnose.unblocks_title': 'Active temporary unblocks',
        'diagnose.unblocks_empty': 'No temporary unblocks are active.',
        'diagnose.unblocks_everyone': 'Everyone',
        'diagnose.unblocks_remaining': '{0} left',
        'diagnose.unblocks_minutes': '{0} min',
        'diagnose.unblocks_hours': '{0} h',
        'diagnose.unblocks_end': 'End now',
        'diagnose.unblocks_ended': 'The unblock has been ended.',
        'diagnose.unblocks_end_failed': 'The unblock could not be ended.',
        'diagnose.open_rewrites': 'Manage DNS rewrites',
        'diagnose.verdict.zone_not_forwarded': 'AdGuard bypasses your Technitium zone',
        'diagnose.verdict.zone_not_forwarded_desc': 'Technitium has a matching zone, but AdGuard Home asks a different server. Entries in your zone are therefore ignored. Add a forwarding rule to Technitium.',
        'diagnose.open_rules': 'Manage forwarding rules',
        'diagnose.reason.FilteredBlackList': 'A blocklist rule matched.',
        'diagnose.reason.blocked_cname': 'The domain points to a blocked CNAME target.',
        'diagnose.reason.FilteredSafeBrowsing': 'Safe browsing flagged the domain.',
        'diagnose.reason.FilteredParental': 'Parental control blocked the domain.',
        'diagnose.reason.FilteredInvalid': 'The domain is not valid, so it was blocked.',
        'diagnose.reason.FilteredBlockedService': 'A blocked service matched.',
        'diagnose.reason.Rewrite': 'A DNS rewrite answers this domain.',
        'diagnose.reason.RewriteEtcHosts': 'A hosts-file rewrite answers this domain.',
        'diagnose.reason.RewriteRule': 'A rewrite rule answers this domain.',
        'diagnose.reason.FilteredSafeSearch': 'SafeSearch is enforced.',
        'diagnose.reason.NotFilteredNotFound': 'No blocking rule matched.',
        'diagnose.reason.NotFilteredWhiteList': 'A whitelist rule allows this domain.',
        'diagnose.reason.other': 'The filter returned {0}.',
        // Forwarding rules & rewrites tabs
        'forwarding.tab_rules': 'Forwarding rules',
        'forwarding.tab_rewrites': 'DNS rewrites',
        'forwarding.rules_desc': 'Forward specific domains to custom DNS servers.',
        'forwarding.add_rule': 'Add rule',
        'forwarding.domains': 'Domains',
        'forwarding.domains_hint': 'Comma-separated. Use *.example.com for subdomains only.',
        'forwarding.servers': 'DNS servers',
        'forwarding.servers_hint': 'Comma-separated, for example 1.1.1.1 or dns-technitium:53.',
        'forwarding.no_rules': 'No forwarding rules configured.',
        'forwarding.default_upstream': 'Default upstreams',
        'forwarding.unqualified_names': 'Unqualified names',
        'forwarding.delete_rule_title': 'Remove forwarding rule?',
        'forwarding.delete_rule_message': 'Remove the rule {0}?',
        'forwarding.rule_added': 'Forwarding rule added.',
        'forwarding.rule_deleted': 'Forwarding rule removed.',
        'forwarding.rule_failed': 'The forwarding rule could not be saved.',
        'forwarding.rule_exists': 'This forwarding rule already exists.',
        'forwarding.rewrites_desc': 'Answer domains locally instead of asking an upstream.',
        'forwarding.add_rewrite': 'Add rewrite',
        'forwarding.rewrite_domain': 'Domain',
        'forwarding.rewrite_answer': 'Answer',
        'forwarding.rewrite_type': 'Type',
        'forwarding.rewrite_type_hint': 'The type is derived from the answer (A, AAAA or CNAME).',
        'forwarding.no_rewrites': 'No DNS rewrites configured.',
        'forwarding.delete_rewrite_title': 'Remove DNS rewrite?',
        'forwarding.delete_rewrite_message': 'Remove the rewrite for {0}?',
        'forwarding.rewrite_added': 'Rewrite added.',
        'forwarding.rewrite_deleted': 'Rewrite removed.',
        'forwarding.rewrite_failed': 'The rewrite could not be saved.',
        // Notifications
        'notifications.title': 'Notifications',
        'notifications.description': 'Get a message when new devices appear, a service fails or DNS protection is paused. Messages are sent in the background, even while this dashboard is closed.',
        'notifications.enabled': 'Enable notifications',
        'notifications.enabled_desc': 'When off, no messages are sent and no events are monitored.',
        'notifications.language': 'Message language',
        'notifications.language_desc': 'Language of the notification texts, independent of the dashboard language.',
        'notifications.language_en': 'English',
        'notifications.language_de': 'German',
        'notifications.hours': 'Protection off: warn after (hours)',
        'notifications.hours_desc': 'Warn when DNS protection stays off for this long (1-72 hours).',
        'notifications.events_title': 'Events',
        'notifications.event_new_device': 'New device',
        'notifications.event_new_device_desc': 'A device shows up in the DHCP leases for the first time.',
        'notifications.event_backend_down': 'Backend down',
        'notifications.event_backend_down_desc': 'AdGuard Home or Technitium is unreachable for 3 minutes.',
        'notifications.event_upstream_down': 'Upstream failing',
        'notifications.event_upstream_down_desc': 'An upstream DNS server stops answering correctly for 5 minutes.',
        'notifications.event_dyndns_error': 'DynDNS error',
        'notifications.event_dyndns_error_desc': 'A dynamic DNS record fails to update for 10 minutes.',
        'notifications.event_protection_paused': 'Protection paused',
        'notifications.event_protection_paused_desc': 'DNS protection stays disabled longer than the configured time.',
        'notifications.pending_count': 'Waiting messages: {0}',
        'notifications.pending_desc': 'Messages are retried for up to 24 hours.',
        'notifications.channels_title': 'Channels',
        'notifications.ntfy': 'ntfy',
        'notifications.telegram': 'Telegram',
        'notifications.webhook': 'Webhook',
        'notifications.server_url': 'Server URL',
        'notifications.topic': 'Topic',
        'notifications.ntfy_hint': 'On the public ntfy.sh server, anyone who knows the topic can read along. Choose a hard to guess topic or use your own server.',
        'notifications.token': 'Access token (optional)',
        'notifications.chat_id': 'Chat ID',
        'notifications.chat_id_hint': 'Send your bot a message first, otherwise it is not allowed to write to you.',
        'notifications.telegram_hint': 'Create a bot with @BotFather in Telegram and put its token here.',
        'notifications.bot_token': 'Bot token',
        'notifications.webhook_stored_at': 'Stored server: {0}',
        'notifications.webhook_hint': 'The event is sent to your URL as JSON.',
        'notifications.webhook_url': 'Webhook URL',
        'notifications.webhook_secret': 'Signature secret (optional)',
        'notifications.webhook_signature_hint': 'With a secret, every request carries an X-Signature-256 header (HMAC-SHA256 of the body).',
        'notifications.secret_stored': 'Stored – leave empty to keep it',
        'notifications.secret_placeholder': 'Nothing stored yet',
        'notifications.remove_secret': 'Remove',
        'notifications.secret_will_remove': 'Will be removed when you save.',
        'notifications.send_test': 'Send test',
        'notifications.testing': 'Sending...',
        'notifications.test_success': 'Test message sent.',
        'notifications.test_failed': 'Test failed: {0}',
        'notifications.not_configured': 'This channel is not configured completely yet.',
        'notifications.save_first': 'Save your changes first.',
        'notifications.save': 'Save notifications',
        'notifications.saving': 'Saving...',
        'notifications.saved': 'Notification settings saved.',
        'notifications.save_failed': 'The notification settings could not be saved.',
        'notifications.loading': 'Loading notification settings...',
        'notifications.load_failed': 'The notification settings could not be loaded.',
        'notifications.last_success': 'Last success',
        'notifications.last_error': 'Last error',
        'notifications.never': 'Never',
        'notifications.active': 'Active',
        'notifications.inactive': 'Inactive',
        'notifications.error.invalid_ntfy_url': 'The ntfy server URL must be a valid http(s) URL without credentials.',
        'notifications.error.invalid_ntfy_topic': 'The ntfy topic may only contain letters, digits, - and _ (1-64 characters).',
        'notifications.error.invalid_telegram_token': 'The bot token is not valid. It has the form 123456789:AA…',
        'notifications.error.invalid_telegram_chat': 'The chat ID must be a number or @channelname.',
        'notifications.error.invalid_webhook_url': 'The webhook URL must be a valid http(s) URL without credentials.',
        'notifications.error.invalid_hours': 'The pause time must be between 1 and 72 hours.',
        'notifications.error.no_channel': 'Enable at least one channel before turning notifications on.',
    },
    de: {
        'app.title': 'UnifiedDNS',
        'overview.title': 'Übersicht',
        'nav.overview': 'Übersicht',
        'nav.adguard_controls': 'AdGuard Steuerung',
        'nav.filtering': 'Filter & Blocklisten',
        'nav.forwarding': 'Weiterleitung / Zonen',
        'nav.service_blocking': 'Dienste blockieren',
        'nav.client_management': 'Client-Verwaltung',
        'nav.query_log': 'Abfrageprotokoll',
        'nav.technitium_controls': 'Technitium Steuerung',
        'nav.zones_records': 'Zonen & Einträge',
        'nav.system': 'System',
        'nav.dhcp': 'DHCP-Server',
        'nav.advanced': 'Erweiterter Zugriff',
        'nav.settings': 'Einstellungen',
        'nav.diagnose': 'Diagnose',
        'user.admin': 'Administrator',
        'user.logout': 'Abmelden',
        'settings.title': 'Systemeinstellungen',
        'settings.subtitle': 'Verwalten Sie globale Konfigurationen und Integrationen.',
        'settings.system_status': 'Systemstatus',
        'settings.refresh': 'Status aktualisieren',
        'settings.adguard': 'AdGuard Home',
        'settings.adguard_desc': 'Rekursives DNS & Filterung',
        'settings.connected': 'Verbunden',
        'settings.error': 'Fehler',
        'settings.technitium': 'Technitium DNS',
        'settings.technitium_desc': 'Autoritatives DNS',
        'settings.dhcp': 'DHCP-Server',
        'settings.dhcp_desc': 'Technitium DHCP',
        'settings.active': 'Aktiv',
        'settings.waiting': 'Warten...',
        'settings.backup_restore': 'Sichern & Wiederherstellen',
        'settings.export_config': 'Konfiguration exportieren',
        'settings.export_desc': 'Laden Sie ein Backup der AdGuard- und Technitium-Konfigurationen herunter.',
        'settings.download_backup': 'Backup herunterladen',
        'settings.import_config': 'Konfiguration importieren',
        'settings.import_desc': 'Stellen Sie die Konfiguration aus einer vorherigen Backup-Datei wieder her.',
        'settings.warning': 'Warnung: Dies überschreibt die aktuellen Einstellungen und startet die Dienste neu.',
        'settings.select_file': 'Backup-Datei auswählen',
        // Dashboard
        'dashboard.title': 'Netzwerk-Übersicht',
        'dashboard.subtitle': 'Echtzeit-Status Ihrer DNS-Infrastruktur.',
        'dashboard.total_queries': 'Gesamtanfragen',
        'dashboard.threats_blocked': 'Bedrohungen blockiert',
        'dashboard.protection': 'Schutz',
        'dashboard.performance': 'Leistung',
        'dashboard.last_24h': 'Letzte 24h',
        'dashboard.blocked': 'blockiert',
        'dashboard.active': 'Aktiv',
        'dashboard.disabled': 'Deaktiviert',
        'dashboard.status_ok': 'Alles in Ordnung',
        'dashboard.status_error': 'Handlung erforderlich',
        'dashboard.avg_time': 'Durchschn. Verarbeitungszeit',
        'dashboard.dns_traffic': 'DNS-Traffic (24h)',
        'dashboard.queries_per_hour': 'Anfragen pro Stunde',
        'dashboard.top_queried': 'Meistgefragte Domains',
        'dashboard.top_blocked': 'Blockierte Domains',
        'dashboard.top_clients': 'Top Clients',
        'dashboard.infra_status': 'Infrastruktur-Status',
        'dashboard.operational': 'Betriebsbereit',
        'dashboard.disconnected': 'Getrennt',
        'dashboard.primary_dns': 'Primärer DNS / Filter',
        'dashboard.recursive_resolver': 'Rekursiver Resolver',
        'dashboard.dashboard_api': 'Dashboard API',
        'dashboard.no_records': 'Keine Einträge gefunden',
        'dashboard.unknown': 'Unbekannt',
        'dashboard.upstream_response_times': 'Upstream-Antwortzeiten',
        'dashboard.upstream_server': 'Server',
        'dashboard.upstream_avg_time': 'Durchschn. Zeit',
        'dashboard.upstream_queries': 'Anfragen',
        'dashboard.ms': 'ms',
        // Filtering
        'filtering.title': 'Filterung & Zugriffskontrolle',
        'filtering.subtitle': 'Verwalten Sie globale Listen, Client-Regeln und DNS-Weiterleitung.',
        'filtering.global_rules': 'Globale Regeln',
        'filtering.client_rules': 'Client-Regeln',
        'filtering.protection_settings': 'Schutzeinstellungen',
        'filtering.dns_protection': 'DNS-Schutz',
        'filtering.dns_protection_desc': 'DNS-Filterung und Blockierung aktivieren',
        'filtering.parental_control': 'Kindersicherung',
        'filtering.parental_control_desc': 'Nicht jugendfreie Inhalte blockieren',
        'filtering.safe_browsing': 'Sicheres Surfen',
        'filtering.safe_browsing_desc': 'Malware- und Phishing-Domains blockieren',
        'filtering.safe_search': 'Sichere Suche',
        'filtering.safe_search_desc': 'Sichere Suche auf Suchmaschinen erzwingen',
        'filtering.global_custom_rules': 'Globale Benutzerregeln',
        'filtering.global_custom_rules_desc': 'Domains manuell für alle blockieren oder zulassen.',
        'filtering.add_rule': 'Regel hinzufügen',
        'filtering.syntax_examples': 'Syntax-Beispiele',
        'filtering.filter_blocklists': 'Filter-Blocklisten',
        'filtering.filter_blocklists_desc': 'DNS-Anfragen, die diesen Listen entsprechen, werden blockiert.',
        'filtering.allow_whitelists': 'Zulassungslisten (Whitelists)',
        'filtering.allow_whitelists_desc': 'Domains, die diesen Listen entsprechen, werden immer zugelassen.',
        'filtering.refresh_lists': 'Listen aktualisieren',
        'filtering.browse_predefined': 'Vordefinierte durchsuchen',
        'filtering.import_csv': 'CSV importieren',
        'filtering.add_list': 'Liste hinzufügen',
        'filtering.add_whitelist': 'Whitelist hinzufügen',
        'filtering.add_blocklist': 'Blocklist hinzufügen',
        'filtering.edit_list': 'Liste bearbeiten',
        'filtering.name': 'Name',
        'filtering.url': 'URL',
        'filtering.cancel': 'Abbrechen',
        'filtering.add': 'Hinzufügen',
        'filtering.save': 'Speichern',
        'filtering.add_custom_rule': 'Benutzerregel hinzufügen',
        'filtering.browse_whitelists': 'Whitelists durchsuchen',
        'filtering.browse_blocklists': 'Blocklists durchsuchen',
        'filtering.search_lists': 'Listen durchsuchen...',
        'filtering.select_all_available': 'Alle verfügbaren auswählen',
        'filtering.deselect_all': 'Alle abwählen',
        'filtering.loading_lists': 'Lade Listen von GitHub...',
        'filtering.failed_load_csv': 'CSV konnte nicht geladen werden',
        'filtering.showing_fallback': 'Zeige stattdessen Fallback-Listen.',
        'filtering.added': 'Hinzugefügt',
        'filtering.select': 'Auswählen',
        'filtering.selected': 'Ausgewählt',
        'filtering.no_results': 'Keine Ergebnisse gefunden',
        'filtering.lists_selected': 'Liste(n) ausgewählt',
        'filtering.clear_selection': 'Auswahl aufheben',
        'filtering.add_selected_lists': 'Ausgewählte Listen hinzufügen',
        'filtering.adding': 'Hinzufügen...',
        'filtering.upload_csv_desc': 'Laden Sie eine CSV-Datei mit Filterlisten hoch. Spalten: enabled,url,name,id',
        'filtering.click_upload': 'Klicken zum Hochladen',
        'filtering.drag_drop': 'oder Drag & Drop',
        'filtering.supports_csv': 'Unterstützt .csv und .txt',
        'filtering.parsing_csv': 'Verarbeite CSV...',
        'filtering.found_lists': 'Gefundene Listen',
        'filtering.selected_import': 'für Import ausgewählt',
        'filtering.select_all': 'Alle auswählen',
        'filtering.upload_different': 'Andere Datei hochladen',
        'filtering.import_lists': 'Liste(n) importieren',
        'filtering.client_selector_label': 'Client zur Verwaltung auswählen',
        'filtering.choose_client': 'Client wählen',
        'filtering.configure_new_client': 'Neuen Client konfigurieren',
        'filtering.new_client_desc': 'Dieses Gerät wurde im Netzwerk erkannt, ist aber noch kein Client. Erstellen Sie einen Eintrag, um Regeln festzulegen.',
        'filtering.client_name': 'Client-Name',
        'filtering.ip_address': 'IP-Adresse',
        'filtering.mac_address': 'MAC-Adresse',
        'filtering.create_client': 'Client erstellen',
        'filtering.blocked_domains': 'Blockierte Domains',
        'filtering.blocked_domains_desc': 'Domains strikt blockiert für',
        'filtering.allowed_domains': 'Erlaubte Domains',
        'filtering.allowed_domains_desc': 'Domains erlaubt für (umgeht Blocklisten)',
        'filtering.no_blocked_domains': 'Keine blockierten Domains',
        'filtering.no_allowed_domains': 'Keine erlaubten Domains',
        'filtering.select_client_msg': 'Wählen Sie einen Client, um dessen Regeln zu verwalten.',
        'filtering.temporarily_disable': 'Vorübergehend deaktivieren für:',
        'filtering.stay_off': 'Aus bleiben',
        'filtering.protection_paused': 'Schutz pausiert:',
        'filtering.enable_now': 'Jetzt aktivieren',
        'filtering.configured_clients': 'Konfigurierte Clients',
        'filtering.recognized_devices': 'Erkannte Geräte (Neu erstellen)',
        'filtering.no_clients_found': 'Keine Clients oder Geräte gefunden',
        'filtering.suggested': 'Empfohlen',
        'filtering.optional': 'Optional',
        'filtering.failed_pause_timer': 'Pause-Timer konnte nicht gesetzt werden. Bitte versuchen Sie es erneut.',
        'filtering.failed_update_protection': 'Schutzeinstellung konnte nicht aktualisiert werden:',
        'filtering.action_failed': 'Aktion fehlgeschlagen:',

        // Forwarding
        'forwarding.title': 'Weiterleitung & Upstreams',
        'forwarding.subtitle': 'Verwalten Sie globale AdGuard Upstream-Server und Zonen.',
        'forwarding.adguard_upstreams': 'AdGuard Upstream-Server',
        'forwarding.adguard_upstreams_desc': 'Standard-DNS-Server für externe Abfragen.',
        'forwarding.save_changes': 'Änderungen speichern',
        'forwarding.predefined_providers': 'Vordefinierte Anbieter...',
        'forwarding.ip_or_url': 'IP-Adresse oder URL (z.B. 1.1.1.1)',
        'forwarding.upstream_placeholder': 'IP-Adresse oder URL (z.B. 1.1.1.1)',
        'forwarding.no_upstreams': 'Keine Upstream-Server konfiguriert. DNS-Auflösung könnte fehlschlagen.',
        'forwarding.save_upstream_error': 'Upstream-Server konnten nicht gespeichert werden.',
        'forwarding.fetch_data_error': 'Daten konnten nicht geladen werden.',
        'forwarding.technitium_zones': 'Technitium Zonen (Schreibgeschützt)',
        'forwarding.technitium_zones_desc': 'Diese Zonen werden verwaltet über',
        'forwarding.technitium_controls': 'Technitium Steuerung > Zonen & Einträge',
        'forwarding.domain_zone': 'Domain / Zone',
        'forwarding.type': 'Typ',
        'forwarding.target_forwarder': 'Ziel / Forwarder',
        'forwarding.status': 'Status',
        'forwarding.managed_by': 'Verwaltet von',
        'forwarding.ad_domain': 'AD Domain',
        'forwarding.technitium_zone': 'Technitium Zone',
        'forwarding.local': 'Lokal',
        'forwarding.no_zones': 'Keine Weiterleitungszonen konfiguriert.',

        // Services
        'services.title': 'Dienste blockieren',
        'services.subtitle': 'Blockieren Sie beliebte Anwendungen und konfigurieren Sie Pausenzeiten.',
        'services.pause_blocking': 'Dienstblockierung pausieren',
        'services.time_zone': 'Zeitzone',
        'services.start_time': 'Pausen-Startzeit',
        'services.end_time': 'Pausen-Endzeit',
        'services.days': 'Wochentage',
        'services.save_schedule': 'Zeitplan speichern',
        'services.saving': 'Speichern...',
        'services.schedule_saved': 'Zeitplan gespeichert!',
        'services.blocked_services': 'Blockierte Dienste',
        'services.filter_services': 'Dienste filtern...',
        'services.no_services_found': 'Keine Dienste gefunden für',

        // DHCP
        'dhcp.title': 'DHCP-Server',
        'dhcp.subtitle': 'Verwalten Sie Netzwerkadresszuweisungen und Leases.',
        'dhcp.technitium_leases': 'Technitium Leases',
        'dhcp.adguard_dhcp': 'AdGuard DHCP',
        'dhcp.opnsense_discovery': 'OPNsense Erkennung',
        'dhcp.create_scope': 'Bereich erstellen',
        'dhcp.static_lease': 'Statische Lease',
        'dhcp.ip_range': 'IP-Bereich',
        'dhcp.gateway': 'Gateway',
        'dhcp.mask': 'Subnetzmaske',
        'dhcp.dns_servers': 'DNS-Server',
        'dhcp.lease_time': 'Lease-Zeit',
        'dhcp.active_leases': 'Aktive Leases',
        'dhcp.available': 'Verfügbar',
        'dhcp.hostname': 'Hostname',
        'dhcp.ip': 'IP-Adresse',
        'dhcp.mac': 'MAC-Adresse',
        'dhcp.type': 'Typ',
        'dhcp.expires': 'Läuft ab',
        'dhcp.actions': 'Aktionen',
        'dhcp.unknown': 'Unbekannt',
        'dhcp.no_leases': 'Keine Leases gefunden.',
        'dhcp.opnsense_no_leases': 'Keine Leases in OPNsense gefunden.',
        'dhcp.opnsense_not_configured': 'OPNsense ist in den Einstellungen nicht konfiguriert.',
        'dhcp.add_static': 'Statische Lease hinzufügen',
        'dhcp.scope_name': 'Bereichsname',
        'dhcp.start_ip': 'Start-Adresse',
        'dhcp.end_ip': 'End-Adresse',
        'dhcp.description': 'Beschreibung',
        'dhcp.enable_scope': 'Bereich aktivieren',
        'dhcp.disable_scope': 'Bereich deaktivieren',
        'dhcp.delete_scope': 'Bereich löschen',
        'dhcp.scope_modal_title_create': 'Neuen DHCP-Bereich erstellen',
        'dhcp.scope_modal_title_edit': 'Bereich bearbeiten: {0}',
        'dhcp.tab_general': 'Allgemein',
        'dhcp.tab_dns': 'DNS & Domain',
        'dhcp.tab_network': 'Netzwerk & Boot',
        'dhcp.tab_advanced': 'Erweitert',
        'dhcp.ping_check': 'Ping-Check',
        'dhcp.enable_ping_check': 'Ping-Check aktivieren',
        'dhcp.timeout': 'Timeout (ms)',
        'dhcp.retries': 'Wiederholungen',
        'dhcp.domain_name': 'Domain-Name',
        'dhcp.dns_updates': 'DNS-Updates',
        'dhcp.enable_dns_updates': 'DNS-Updates aktivieren',
        'dhcp.overwrite_records': 'Vorhandene A-Records überschreiben',
        'dhcp.ntp_servers': 'NTP-Server',
        'dhcp.boot_file': 'Boot-Dateiname',
        'dhcp.next_server': 'Nächster Server (TFTP)',
        'dhcp.reserved_only': 'Nur reservierte Leases zulassen',
        'dhcp.block_macs': 'Lokal verwaltete MACs blockieren',
        'dhcp.ignore_client_id': 'Client-Identifier ignorieren',
        'dhcp.delete_scope_confirm': 'Möchten Sie den Bereich "{0}" wirklich löschen?',
        'dhcp.delete_lease_confirm': 'Statische Lease für {0} entfernen?',
        'dhcp.offer_delay': 'Angebotsverzögerung (ms)',
        'dhcp.custom_dns': 'Benutzerdefinierte DNS-Server-IPs',
        'dhcp.create_first_scope': 'Ersten Bereich erstellen',
        'dhcp.create_first_scope_desc': 'Definieren Sie einen Subnetzbereich, um IP-Adressen bereitzustellen.',
        'dhcp.adguard_status': 'AdGuard DHCP Status',
        'dhcp.server_disabled': 'Server ist deaktiviert',
        'dhcp.enable_dhcp_desc': 'Der DHCP-Server muss aktiviert sein, damit AdGuard Ihre Netzwerkadressen verwalten kann.',
        'dhcp.sync_dns': 'Sync zu Technitium DNS',
        'dhcp.no_description': 'Keine Beschreibung',
        'dhcp.scope_name_placeholder': "Aktuell ist 'Default' Standard",
        'dhcp.scope_name_help': 'Eindeutiger Name für diesen Bereich.',
        'dhcp.lease_time_help': '86400 = 1 Tag',
        'dhcp.offer_delay_help': 'Verzögerung vor dem Senden von DHCPOFFER.',
        'dhcp.ping_check_help': 'Prüfen, ob IP verwendet wird, bevor zugewiesen wird.',
        'dhcp.domain_name_help': 'Domain-Name, der Clients zugewiesen wird (Option 15).',
        'dhcp.dns_updates_help': 'Forward/Reverse DNS-Einträge automatisch aktualisieren.',
        'dhcp.overwrite_records_help': 'Überschreiben vorhandener DNS A-Einträge zulassen.',
        'dhcp.dns_servers_help': "Leer lassen, um die eigene IP-Adresse dieses Servers zu verwenden.",
        'dhcp.dns_servers_placeholder': 'z.B. 1.1.1.1 (kommagetrennt)',
        'dhcp.dns_servers_input_help': 'Option 6',
        'dhcp.ntp_servers_help': 'Option 42',
        'dhcp.boot_file_help': 'Option 67',
        'dhcp.next_server_help': 'Option 66 / siaddr',
        'dhcp.reserved_only_help': 'Dynamische Zuweisung für unbekannte Clients blockieren.',
        'dhcp.block_macs_help': 'Zufällige MAC-Adressen ablehnen.',
        'dhcp.ignore_client_id_help': 'MAC-Adresse als Identifikator anstelle von Option 61 verwenden.',

        // Clients
        'clients.title': 'Client-Verwaltung',
        'clients.subtitle': 'Konfigurieren Sie DNS-Richtlinien und Schutzeinstellungen pro Gerät.',
        'clients.add_client': 'Client hinzufügen',
        'clients.search_placeholder': 'Suche nach Name oder IP/MAC-Adresse...',
        'clients.failed_load': 'Clients konnten nicht geladen werden',
        'clients.no_clients': 'Keine Clients gefunden',
        'clients.edit_client': 'Client bearbeiten',
        'clients.add_new_client': 'Neuen Client hinzufügen',
        'clients.basic_info': 'Basis-Informationen',
        'clients.client_name': 'Client-Name',
        'clients.identifiers': 'Identifikatoren (IP, MAC, CIDR)',
        'clients.tags': 'Tags',
        'clients.protection_settings': 'Schutzeinstellungen',
        'clients.global_settings': 'Globale Einstellungen',
        'clients.use_global': 'Von serverweiten Regeln erben',
        'clients.dns_filtering': 'DNS-Filterung',
        'clients.safe_browsing': 'Safe Browsing',
        'clients.parental_control': 'Kindersicherung',
        'clients.safe_search': 'Sichere Suche',
        'clients.whitelist': 'Client Whitelist',
        'clients.whitelist_desc': 'Domänen, die speziell für diesen Client erlaubt sind.',
        'clients.no_whitelist': 'Keine benutzerdefinierten erlaubten Domänen für diesen Client.',
        'clients.create_first': 'Bitte erstellen Sie zuerst den Client, um spezifische Regeln hinzuzufügen.',
        'clients.blocklist': 'Client Blocklist',
        'clients.blocklist_desc': 'Domänen, die speziell für diesen Client blockiert sind.',
        'clients.no_blocklist': 'Keine benutzerdefinierten blockierten Domänen für diesen Client.',
        'clients.blocked_services': 'Blockierte Dienste',
        'clients.blocked_services_desc': 'Dienste, die den serverweiten Regeln entsprechen, werden standardmäßig blockiert',
        'clients.use_global_blocked': 'Globale blockierte Dienste verwenden',
        'clients.use_global_blocked_desc': 'Serverweite Liste blockierter Dienste verwenden',
        'clients.block_all': 'Alle blockieren',
        'clients.unblock_all': 'Alle freigeben',
        'clients.delete_client': 'Client löschen',
        'clients.delete_confirm': 'Client löschen',

        // Logs
        'logs.title': 'Abfrageprotokoll',
        'logs.subtitle': 'Echtzeit-DNS-Abfrageinspektion.',
        'logs.clear_logs': 'Protokolle löschen',
        'logs.clear_confirm': 'Sind Sie sicher, dass Sie das Abfrageprotokoll löschen möchten?',
        'logs.search_placeholder': 'Suche nach Domain, Client-IP oder Antwort...',
        'logs.all_queries': 'Alle Abfragen',
        'logs.blocked': 'Blockiert',
        'logs.blocked_services': 'Blockierte Dienste',
        'logs.blocked_threats': 'Blockierte Bedrohungen',
        'logs.blocked_parental': 'Durch Kindersicherung blockiert',
        'logs.processed': 'Verarbeitet',
        'logs.filtered': 'Gefiltert',
        'logs.rewritten': 'Umgeschrieben',
        'logs.safe_search': 'Sichere Suche',
        'logs.time': 'Zeit',
        'logs.status': 'Status',
        'logs.client': 'Client',
        'logs.domain': 'Domain',
        'logs.answer_upstream': 'Antwort / Upstream',
        'logs.no_logs': 'Keine Protokolle gefunden, die Ihren Kriterien entsprechen.',
        'logs.load_more': 'Mehr Protokolle laden',
        'logs.client_details': 'Client-Details',
        'logs.ip_address': 'IP-Adresse',
        'logs.hostname': 'Hostname',
        'logs.proto': 'Proto',
        'logs.response_info': 'Antwort-Info',
        'logs.whitelist_global': 'Global zulassen',
        'logs.block_global': 'Global blockieren',
        'logs.elapsed': 'Dauer',
        'logs.upstream': 'Upstream',
        'logs.client_operations': 'Client-Operationen',
        'logs.unconfigured_client': 'Nicht konfigurierter Client',
        'logs.no_client_ip': 'Kein Client entspricht IP',
        'logs.create_client': 'Client erstellen',
        'logs.create_client_desc': 'Erstellt einen neuen Client mit IP',
        'logs.detected_hostname': 'Erkannter Hostname',
        'logs.select_client': 'Client auswählen',
        'logs.block_client': 'Für Client blockieren',
        'logs.whitelist_client': 'Für Client zulassen',
        'logs.question': 'Frage',
        'logs.matched_rules': 'Übereinstimmende Regeln',
        'logs.list_id': 'Listen-ID',
        'logs.answer': 'Antwort',
        'logs.type': 'Typ',
        'logs.value': 'Wert',
        'logs.ttl': 'TTL',
        'logs.view_json': 'Raw JSON anzeigen',

        // Zones
        'zones.title': 'DNS-Zonen',
        'zones.subtitle': 'Verwalten Sie DNS-Zonen und Active Directory-Domain-Weiterleitungen.',
        'zones.search_placeholder': 'Zonen, IPs suchen...',
        'zones.reset_cache': 'Cache zurücksetzen',
        'zones.refresh': 'Zonen aktualisieren',
        'zones.add_zone': 'Zone hinzufügen',
        'zones.error': 'Fehler',
        'zones.zone_domain': 'Zone / Domain',
        'zones.type': 'Typ',
        'zones.target': 'Ziel',
        'zones.status': 'Status',
        'zones.actions': 'Aktionen',
        'zones.active_directory': 'Active Directory',
        'zones.reverse_dns': 'Reverse DNS',
        'zones.primary': 'Primär',
        'zones.internal': 'Intern',
        'zones.active': 'Aktiv',
        'zones.pending': 'Ausstehend',
        'zones.delete_zone_confirm': 'Zone "{0}" löschen?\n\nDies wird:\n• Die Zone aus Technitium löschen\n• Die Weiterleitungsregel aus AdGuard entfernen',
        'zones.delete_ad_confirm': 'AD-Weiterleitung für "{0}" löschen?\n\nDies wird die Weiterleitungsregel aus AdGuard entfernen.',
        'zones.no_zones_match': 'Keine Zonen entsprechen Ihrer Suche.',
        'zones.no_zones_configured': 'Keine Zonen konfiguriert. Klicken Sie auf "Zone hinzufügen", um zu beginnen.',
        'zones.loading': 'Lade Zonen...',
        'zones.add_dns_zone': 'DNS-Zone hinzufügen',
        'zones.custom_zone': 'Benutzerdefinierte Zone',
        'zones.custom_zone_desc': 'Zone in Technitium erstellen (Primär oder Bedingt)',
        'zones.ad_domain': 'Active Directory',
        'zones.ad_domain_desc': 'Weiterleitung an vorhandene DC DNS-Server',
        'zones.reverse_dns_desc': 'PTR-Lookup-Helfer (in-addr.arpa)',
        'zones.ad_domain_name': 'AD Domain-Name',
        'zones.subnet': 'Subnetz (z.B. 192.168.1.0)',
        'zones.zone_name': 'Zonen-Name',
        'zones.will_create_zone': 'Erstellt Zone: ',
        'zones.dc_ips': 'Domain Controller IPs',
        'zones.dc_ips_desc': 'Kommagetrennte Liste von DC-IP-Adressen mit DNS-Rolle',
        'zones.zone_type': 'Zonen-Typ',
        'zones.upstream_provider': 'Upstream-Anbieter',
        'zones.select_provider': 'Anbieter auswählen...',
        'zones.forwarder_ip': 'Forwarder IP',
        'zones.protocol': 'Protokoll',
        'zones.forwarder_desc': 'DNS-Server, an den Anfragen weitergeleitet werden, wenn keine lokalen Einträge gefunden werden',
        'zones.ad_mode_desc': 'Active Directory Modus:',
        'zones.custom_mode_desc': 'Benutzerdefinierter Zonen-Modus:',
        'zones.conditional_forwarder_desc': 'Lokale Einträge werden aufgelöst, unbekannte Einträge weitergeleitet an ',
        'zones.manual_records_desc': 'Sie können A, CNAME, TXT Einträge manuell hinzufügen.',
        'zones.forwarding_notice': 'AdGuard leitet {0} an Technitium weiter.',
        'zones.creating': 'Erstelle...',
        'zones.add_ad_domain': 'AD Domain hinzufügen',
        'zones.create_zone': 'Zone erstellen',
        'zones.cache_cleared': 'DNS-Cache erfolgreich gelöscht!',
        'zones.cache_clear_error': 'Fehler beim Löschen des Caches',
        'zones.cache_clear_confirm': 'Sind Sie sicher, dass Sie den AdGuard DNS-Cache leeren möchten? Dies kann bei DNS-Problemen helfen, aber anfängliche Abfragen vorübergehend verlangsamen.',
        'zones.enter_dc_ip': 'Bitte geben Sie mindestens eine Domain Controller IP ein',
        'zones.enter_forwarder_ip': 'Bitte geben Sie eine Forwarder IP für die bedingte Weiterleitungszone ein',
        'zones.failed_create': 'Zone konnte nicht erstellt werden',
        'zones.failed_delete': 'Zone konnte nicht gelöscht werden',
        'zones.technitium_docker': 'Technitium (docker)',

        // Profiles
        'profiles.active_now': 'Aktiv',
        'profiles.inactive': 'Inaktiv',
        'profiles.activate': 'Aktivieren',
        'profiles.deactivate': 'Deaktivieren',
        'profiles.edit': 'Bearbeiten',
        'profiles.delete': 'Löschen',
        'profiles.create_profile': 'Profil erstellen',
        'profiles.name': 'Profilname',
        'profiles.description': 'Beschreibung',
        'profiles.icon': 'Icon',
        'profiles.color': 'Farbe',
        'profiles.blocked_services': 'Blockierte Dienste',
        'profiles.schedule': 'Zeitplan',
        'profiles.time_zone': 'Zeitzone',
        'profiles.start_time': 'Startzeit',
        'profiles.end_time': 'Endzeit',
        'profiles.days': 'Tage',
        'profiles.mon': 'Mo',
        'profiles.tue': 'Di',
        'profiles.wed': 'Mi',
        'profiles.thu': 'Do',
        'profiles.fri': 'Fr',
        'profiles.sat': 'Sa',
        'profiles.sun': 'So',
        'profiles.save': 'Profil speichern',
        'profiles.cancel': 'Abbrechen',
        'profiles.no_profiles': 'Keine Profile konfiguriert.',
        'profiles.create_first': 'Erstellen Sie Ihr erstes Profil, um zu starten.',
        'profiles.delete_confirm': 'Möchten Sie das Profil "{0}" wirklich löschen?',
        'profiles.applied': 'Profil erfolgreich angewendet!',
        'profiles.apply_error': 'Profil konnte nicht angewendet werden.',
        'profiles.deactivated': 'Profil deaktiviert.',
        'profiles.deactivate_error': 'Profil konnte nicht deaktiviert werden.',
        'profiles.profile_children': 'Kinder',
        'profiles.profile_work': 'Arbeit',
        'profiles.profile_weekend': 'Wochenende',
        'profiles.profile_night': 'Nacht',
        'profiles.profile_custom': 'Benutzerdefiniert',

        // Common
        'common.save_changes': 'Änderungen speichern',
        'settings.running_on': 'Läuft auf',
        'common.error': 'Fehler',
        'common.cancel': 'Abbrechen',
        'common.add': 'Hinzufügen',
        'common.save': 'Speichern',
        'common.delete': 'Löschen',
        'common.retry': 'Erneut versuchen',
        'common.loading': 'Laden...',
        'common.optional': 'Optional',
        'common.all': 'Alle',
        'common.edit': 'Bearbeiten',
        'common.refresh': 'Aktualisieren',

        // Shared UI components
        'ui.dialog': 'Dialog',
        'ui.close_dialog': 'Dialog schließen',
        'ui.confirm': 'Bestätigen',
        'ui.type_to_confirm': '„{0}“ zur Bestätigung eingeben',
        'ui.text_mismatch': 'Der Text stimmt nicht überein.',
        'ui.dismiss_notification': 'Benachrichtigung schließen',
        'ui.nothing_to_show': 'Nichts anzuzeigen',

        // Login
        'login.welcome': 'Willkommen zurück',
        'login.subtitle': 'Melde dich an, um deinen DNS-Server zu verwalten',
        'login.username': 'Benutzername',
        'login.username_placeholder': 'Benutzername eingeben',
        'login.password': 'Passwort',
        'login.password_placeholder': 'Passwort eingeben',
        'login.sign_in': 'Anmelden',
        'login.signing_in': 'Anmeldung läuft...',
        'login.invalid_credentials': 'Benutzername oder Passwort ist falsch',
        'login.failed': 'Bei der Anmeldung ist ein Fehler aufgetreten',
        'login.auth_disabled_title': 'Authentifizierung deaktiviert',
        'login.auth_disabled_desc': 'Du wirst automatisch angemeldet...',

        // Advanced access
        'advanced.title': 'Erweiterter Zugriff',
        'advanced.subtitle': 'Direkter Zugriff auf die Oberflächen der zugrunde liegenden DNS-Dienste. Mit Vorsicht verwenden.',
        'advanced.adguard': 'AdGuard Home',
        'advanced.technitium': 'Technitium DNS',

        // Cloudflare
        'cloudflare.title': 'Cloudflare DNS',
        'cloudflare.subtitle': 'Zonen, DNS-Einträge und DynDNS verwalten',
        'cloudflare.loading_config': 'Cloudflare-Konfiguration wird geladen...',
        'cloudflare.fetch_zones_failed': 'Zonen konnten nicht geladen werden',
        'cloudflare.fetch_records_failed': 'Einträge konnten nicht geladen werden',
        'cloudflare.fetch_dyndns_failed': 'DynDNS-Einträge konnten nicht geladen werden',
        'cloudflare.copied_to_clipboard': '{0} in die Zwischenablage kopiert',
        'cloudflare.copy_failed': 'Kopieren in die Zwischenablage nicht möglich',
        'cloudflare.delete_zone_title': 'Zone {0} löschen?',
        'cloudflare.delete_zone_message_1': 'Dadurch werden',
        'cloudflare.delete_zone_message_2': 'und alle zugehörigen DNS-Einträge aus Cloudflare entfernt. Diese Aktion kann nicht rückgängig gemacht werden.',
        'cloudflare.delete_zone': 'Zone löschen',
        'cloudflare.type_zone_to_confirm': '„{0}“ zur Bestätigung der Löschung eingeben',
        'cloudflare.zone_deleted': 'Zone „{0}“ gelöscht',
        'cloudflare.delete_zone_failed': 'Zone konnte nicht gelöscht werden',
        'cloudflare.delete_record_title': 'DNS-Eintrag löschen?',
        'cloudflare.delete_record_message_1': 'Der {0}-Eintrag',
        'cloudflare.delete_record_message_2': 'wird aus Cloudflare entfernt.',
        'cloudflare.delete_record': 'Eintrag löschen',
        'cloudflare.record_deleted': 'Eintrag gelöscht',
        'cloudflare.delete_record_failed': 'Eintrag konnte nicht gelöscht werden',
        'cloudflare.proxy_enabled': 'Proxy aktiviert',
        'cloudflare.proxy_disabled': 'Proxy deaktiviert',
        'cloudflare.proxy_update_failed': 'Proxy-Einstellung konnte nicht aktualisiert werden',
        'cloudflare.zone': 'Zone',
        'cloudflare.status': 'Status',
        'cloudflare.plan': 'Plan',
        'cloudflare.nameservers': 'Nameserver',
        'cloudflare.actions': 'Aktionen',
        'cloudflare.name': 'Name',
        'cloudflare.type': 'Typ',
        'cloudflare.content': 'Inhalt',
        'cloudflare.ttl': 'TTL',
        'cloudflare.proxy': 'Proxy',
        'cloudflare.open_in_dashboard': '{0} im Cloudflare-Dashboard öffnen',
        'cloudflare.manage': 'Verwalten',
        'cloudflare.copy_content': 'Inhalt kopieren',
        'cloudflare.ttl_seconds': '{0} Sekunden',
        'cloudflare.proxy_on_hint': 'Über Cloudflare proxied – klicken für DNS only',
        'cloudflare.proxy_off_hint': 'DNS only – klicken, um über Cloudflare zu proxyen',
        'cloudflare.proxied': 'Proxied',
        'cloudflare.dns_only': 'DNS only',
        'cloudflare.not_configured_title': 'Cloudflare ist nicht konfiguriert',
        'cloudflare.not_configured_desc': 'Füge in den Einstellungen ein Cloudflare-API-Token oder einen globalen API-Schlüssel hinzu, um Zonen, DNS-Einträge und DynDNS über dieses Dashboard zu verwalten.',
        'cloudflare.open_settings': 'Einstellungen öffnen',
        'cloudflare.tab_zones': 'Zonen',
        'cloudflare.search_dyndns': 'DynDNS-Einträge durchsuchen...',
        'cloudflare.search_records': 'Einträge durchsuchen...',
        'cloudflare.search_zones': 'Zonen durchsuchen...',
        'cloudflare.back_to_zones': 'Zurück zu den Zonen',
        'cloudflare.add_record_hint': 'DNS-Eintrag hinzufügen',
        'cloudflare.zone_not_found_cf': 'Zone in Cloudflare nicht gefunden',
        'cloudflare.add_record': 'Eintrag hinzufügen',
        'cloudflare.zone_not_in_account': 'Diese Zone gehört nicht zum konfigurierten Cloudflare-Konto. Sie kann von hier aus nicht verwaltet werden.',
        'cloudflare.record_count': '{0} von {1} Einträgen',
        'cloudflare.no_records': 'Noch keine Einträge in dieser Zone. Füge einen hinzu, um zu starten.',
        'cloudflare.no_records_filtered': 'Keine Einträge entsprechen dem aktuellen Filter.',
        'cloudflare.no_zones_search': 'Keine Zonen entsprechen deiner Suche.',
        'cloudflare.no_zones': 'Keine Zonen in deinem Cloudflare-Konto gefunden.',
        'cloudflare.zone_not_managed': 'Diese Zone wird nicht vom konfigurierten Cloudflare-Konto verwaltet',
        'cloudflare.record_updated': 'Eintrag aktualisiert',
        'cloudflare.record_created': 'Eintrag erstellt',
        'cloudflare.save_record_failed': 'Eintrag konnte nicht gespeichert werden',
        'cloudflare.modal_title_edit': 'Cloudflare-Eintrag bearbeiten',
        'cloudflare.modal_title_add': 'Cloudflare-Eintrag hinzufügen',
        'cloudflare.update_record': 'Eintrag aktualisieren',
        'cloudflare.create_record': 'Eintrag erstellen',
        'cloudflare.content_ipv4': 'Inhalt (IPv4)',
        'cloudflare.content_ipv6': 'Inhalt (IPv6)',
        'cloudflare.content_target': 'Inhalt (Ziel-Hostname)',
        'cloudflare.content_text': 'Inhalt (Text)',
        'cloudflare.content_mail': 'Inhalt (Mailserver-Hostname)',
        'cloudflare.use_at_for_root': '(für die Root @ verwenden)',
        'cloudflare.name_placeholder': '@ oder Subdomain',
        'cloudflare.full_name': 'Vollständiger Name:',
        'cloudflare.priority': 'Priorität',
        'cloudflare.weight': 'Gewichtung',
        'cloudflare.port': 'Port',
        'cloudflare.target_hostname': 'Ziel (Hostname)',
        'cloudflare.example_sip': 'z. B. sip.example.com',
        'cloudflare.proxied_checkbox': 'Über Cloudflare proxied (orange Wolke)',
        'cloudflare.ttl_auto': 'Automatisch',
        'cloudflare.ttl_1_minute': '1 Minute',
        'cloudflare.ttl_5_minutes': '5 Minuten',
        'cloudflare.ttl_30_minutes': '30 Minuten',
        'cloudflare.ttl_1_hour': '1 Stunde',
        'cloudflare.ttl_1_day': '1 Tag',
        'cloudflare.err_ipv4_required': 'IPv4-Adresse ist erforderlich.',
        'cloudflare.err_ipv4_invalid': 'Gib eine gültige IPv4-Adresse ein, z. B. 192.0.2.1.',
        'cloudflare.err_ipv6_required': 'IPv6-Adresse ist erforderlich.',
        'cloudflare.err_ipv6_invalid': 'Gib eine gültige IPv6-Adresse ein (sie muss „:“ enthalten).',
        'cloudflare.err_target_required': 'Ziel-Hostname ist erforderlich.',
        'cloudflare.err_mail_required': 'Mailserver-Hostname ist erforderlich.',
        'cloudflare.err_priority_range': 'Priorität muss zwischen 0 und 65535 liegen.',
        'cloudflare.err_port_range': 'Port muss zwischen 1 und 65535 liegen.',
        'cloudflare.dyndns_updated': '{0} aktualisiert auf {1}',
        'cloudflare.current_public_ip': 'die aktuelle öffentliche IP',
        'cloudflare.dyndns_already': '{0} verweist bereits auf {1}',
        'cloudflare.dyndns_checked_no_ip': '{0} geprüft – keine öffentliche IP erkannt',
        'cloudflare.dyndns_check_failed': 'DynDNS-Prüfung fehlgeschlagen',
        'cloudflare.dyndns_enabled': '{0} aktiviert',
        'cloudflare.dyndns_disabled': '{0} deaktiviert',
        'cloudflare.dyndns_update_failed': 'DynDNS-Eintrag konnte nicht aktualisiert werden',
        'cloudflare.delete_dyndns_title': 'DynDNS-Eintrag löschen?',
        'cloudflare.delete_dyndns_message_1': 'Die DynDNS-Aktualisierungen für',
        'cloudflare.delete_dyndns_message_2': 'werden gestoppt. Der Cloudflare-Eintrag selbst wird nicht gelöscht.',
        'cloudflare.delete_entry': 'Eintrag löschen',
        'cloudflare.dyndns_deleted': 'DynDNS-Eintrag gelöscht',
        'cloudflare.dyndns_delete_failed': 'DynDNS-Eintrag konnte nicht gelöscht werden',
        'cloudflare.hostname': 'Hostname',
        'cloudflare.interval': 'Intervall',
        'cloudflare.last_ip': 'Letzte IP',
        'cloudflare.last_checked': 'Zuletzt geprüft',
        'cloudflare.enabled': 'Aktiviert',
        'cloudflare.never_checked': 'Noch nie geprüft',
        'cloudflare.status_error': 'Fehler',
        'cloudflare.status_pending': 'Ausstehend',
        'cloudflare.disable_host': '{0} deaktivieren',
        'cloudflare.enable_host': '{0} aktivieren',
        'cloudflare.check_now': 'Jetzt prüfen',
        'cloudflare.no_dyndns_search': 'Keine DynDNS-Einträge entsprechen deiner Suche.',
        'cloudflare.no_dyndns': 'Noch keine DynDNS-Einträge.',
        'cloudflare.no_dyndns_desc': 'DynDNS-Einträge werden im Eintragsdialog einer Zone erstellt: Öffne eine Zone, füge einen A/AAAA-Eintrag hinzu oder bearbeite ihn und aktiviere „DynDNS verwenden“.',
        'cloudflare.open_zones': 'Zonen öffnen',
        'cloudflare.time_never': 'nie',
        'cloudflare.time_seconds_ago': 'vor {0} s',
        'cloudflare.time_minutes_ago': 'vor {0} Min.',
        'cloudflare.time_hours_ago': 'vor {0} Std.',
        'cloudflare.time_days_ago': 'vor {0} Tagen',
        'cloudflare.settings_loading': 'Cloudflare-Einstellungen werden geladen...',
        'cloudflare.load_settings_failed': 'Cloudflare-Konfiguration konnte nicht geladen werden',
        'cloudflare.settings_saved': 'Cloudflare-Konfiguration gespeichert',
        'cloudflare.settings_save_failed': 'Cloudflare-Konfiguration konnte nicht gespeichert werden',
        'cloudflare.server_error': 'Serverfehler',
        'cloudflare.connect_success': 'Verbindung zu Cloudflare erfolgreich',
        'cloudflare.connect_failed': 'Verbindung fehlgeschlagen',
        'cloudflare.connect_failed_detail': 'Verbindung fehlgeschlagen: {0}',
        'cloudflare.request_failed': 'Anfrage fehlgeschlagen',
        'cloudflare.request_failed_http': 'Anfrage fehlgeschlagen (HTTP {0})',
        'cloudflare.remove_title': 'Cloudflare-Zugangsdaten entfernen?',
        'cloudflare.remove_message': 'Das gespeicherte API-Token und der API-Schlüssel werden vom Server gelöscht. Zonen und DNS-Einträge in Cloudflare werden nicht verändert.',
        'cloudflare.remove_credentials': 'Zugangsdaten entfernen',
        'cloudflare.remove_failed': 'Zugangsdaten konnten nicht entfernt werden',
        'cloudflare.credentials_removed': 'Cloudflare-Zugangsdaten entfernt',
        'cloudflare.token_placeholder_stored': '•••••• (gespeichert – leer lassen zum Beibehalten)',
        'cloudflare.token_placeholder': 'Dein Cloudflare-Zone-API-Token',
        'cloudflare.key_placeholder_stored': '•••••• (gespeichert – leer lassen zum Beibehalten)',
        'cloudflare.key_placeholder': 'Dein globaler Cloudflare-API-Schlüssel',
        'cloudflare.integration_title': 'Cloudflare-DNS-Integration',
        'cloudflare.stored_token': 'Zone-API-Token serverseitig gespeichert',
        'cloudflare.stored_key': 'Globaler API-Schlüssel serverseitig gespeichert',
        'cloudflare.no_credentials': 'Keine Zugangsdaten gespeichert',
        'cloudflare.configured': 'Konfiguriert',
        'cloudflare.not_configured': 'Nicht konfiguriert',
        'cloudflare.settings_desc': 'Konfiguriere Cloudflare, um DNS-Zonen direkt aus diesem Dashboard zu übertragen. Du kannst entweder ein Zone-API-Token (empfohlen) oder einen globalen API-Schlüssel verwenden.',
        'cloudflare.zone_api_token': 'Zone-API-Token',
        'cloudflare.global_api_key': 'Globaler API-Schlüssel',
        'cloudflare.email': 'Cloudflare-E-Mail',
        'cloudflare.email_placeholder': 'deine-adresse@example.com',
        'cloudflare.create_token_prefix': 'Erstelle ein Token unter',
        'cloudflare.cloudflare_api_tokens': 'Cloudflare-API-Tokens',
        'cloudflare.create_token_mid': 'mit',
        'cloudflare.create_token_and': 'und',
        'cloudflare.create_token_suffix': 'Berechtigungen.',
        'cloudflare.find_api_key': 'Du findest deinen API-Schlüssel im Cloudflare-Dashboard → Profil → API-Tokens → Global API Key.',
        'cloudflare.testing': 'Wird getestet...',
        'cloudflare.test_connection': 'Verbindung testen',
        'cloudflare.delete_credentials_hint': 'Gespeicherte Cloudflare-API-Zugangsdaten löschen',
        'cloudflare.removing': 'Wird entfernt...',
        'cloudflare.saving': 'Wird gespeichert...',
        'cloudflare.save_config': 'Cloudflare-Konfiguration speichern',
        'cloudflare.credentials_note': 'Die Zugangsdaten werden serverseitig im Daten-Volume gespeichert. Sie werden nie an den Browser gesendet und erscheinen nie in URLs oder Logs.',

        // Zone detail
        'zone_detail.subtitle': 'DNS-Einträge verwalten',
        'zone_detail.back_to_zones': 'Zurück zu den Zonen',
        'zone_detail.search_placeholder': 'Einträge, IPs durchsuchen...',
        'zone_detail.refresh_records': 'Einträge aktualisieren',
        'zone_detail.add_record': 'Eintrag hinzufügen',
        'zone_detail.delete_record_title': '{0}-Eintrag löschen?',
        'zone_detail.delete_record_message_cf': '{0}-Eintrag für {1} löschen? Er wird auch aus Cloudflare entfernt.',
        'zone_detail.delete_record_message': '{0}-Eintrag für {1} löschen?',
        'zone_detail.delete_record': 'Eintrag löschen',
        'zone_detail.delete_record_failed': 'Eintrag konnte nicht gelöscht werden',
        'zone_detail.record_updated': 'Eintrag in Technitium aktualisiert',
        'zone_detail.record_added': 'Eintrag in Technitium hinzugefügt',
        'zone_detail.cf_sync_failed': 'In Technitium gespeichert, aber Cloudflare-Synchronisierung fehlgeschlagen: {0}',
        'zone_detail.cf_sync_failed_delete': 'In Technitium gelöscht, aber Cloudflare-Synchronisierung fehlgeschlagen: {0}',
        'zone_detail.record_deleted': '{0}-Eintrag für {1} gelöscht',
        'zone_detail.update_original_delete_failed': 'Eintrag konnte nicht aktualisiert werden: Ursprünglicher Eintrag konnte nicht gelöscht werden',
        'zone_detail.no_public_ip_error': 'Keine öffentliche IP für Cloudflare eingegeben – Eintrag wurde nicht übertragen',
        'zone_detail.unknown_cf_error': 'Unbekannter Cloudflare-Fehler',
        'zone_detail.fetch_records_failed': 'Einträge konnten nicht geladen werden',
        'zone_detail.add_record_failed': 'Eintrag konnte nicht hinzugefügt werden',
        'zone_detail.error_generic': 'Ein Fehler ist aufgetreten',
        'zone_detail.request_failed': 'Anfrage fehlgeschlagen (HTTP {0})',
        'zone_detail.cf_content_tooltip': 'Cloudflare-Inhalt: {0}',
        'zone_detail.cf_content_tooltip_proxied': 'Cloudflare-Inhalt: {0} (proxied)',
        'zone_detail.dyndns_tooltip': 'DynDNS – letzte IP: {0}',
        'zone_detail.dyndns_last_error': 'Letzter Fehler: {0}',
        'zone_detail.unknown': 'unbekannt',
        'zone_detail.col_name': 'Name',
        'zone_detail.col_type': 'Typ',
        'zone_detail.col_value': 'Wert',
        'zone_detail.col_ttl': 'TTL',
        'zone_detail.col_cloudflare': 'Cloudflare',
        'zone_detail.col_actions': 'Aktionen',
        'zone_detail.internal_only': 'Nur intern',
        'zone_detail.synced': 'Synchronisiert',
        'zone_detail.no_records_search': 'Keine Einträge entsprechen deiner Suche.',
        'zone_detail.no_records': 'Keine Einträge in dieser Zone. Klicke auf „Eintrag hinzufügen“, um zu starten.',
        'zone_detail.modal_title_edit': 'DNS-Eintrag bearbeiten',
        'zone_detail.modal_title_add': 'DNS-Eintrag hinzufügen',
        'zone_detail.enter_public_ip_first': 'Gib zuerst eine öffentliche IP für Cloudflare ein',
        'zone_detail.technitium_internal': 'Technitium (intern)',
        'zone_detail.last_ip_octet': 'Letztes IP-Oktett',
        'zone_detail.name_subdomain': 'Name (Subdomain)',
        'zone_detail.last_ip_octet_placeholder': 'z. B. 50',
        'zone_detail.name_placeholder': '@ für die Root oder Subdomain',
        'zone_detail.type': 'Typ',
        'zone_detail.ip_address': 'IP-Adresse',
        'zone_detail.target': 'Ziel',
        'zone_detail.mail_server': 'Mailserver',
        'zone_detail.text_value': 'Textwert',
        'zone_detail.target_host': 'Ziel-Host',
        'zone_detail.value': 'Wert',
        'zone_detail.priority': 'Priorität',
        'zone_detail.weight': 'Gewichtung',
        'zone_detail.port': 'Port',
        'zone_detail.ttl_seconds': 'TTL (Sekunden)',
        'zone_detail.sync_to_cloudflare': 'Mit Cloudflare synchronisieren',
        'zone_detail.use_dyndns': 'DynDNS verwenden (öffentliche {0} automatisch ermitteln)',
        'zone_detail.check_interval': 'Prüfintervall',
        'zone_detail.check_interval_hint': 'Die öffentliche IP wird in diesem Intervall geprüft und der Cloudflare-Eintrag bei Änderung automatisch aktualisiert.',
        'zone_detail.every_1_minute': 'Jede Minute',
        'zone_detail.every_5_minutes': 'Alle 5 Minuten',
        'zone_detail.every_15_minutes': 'Alle 15 Minuten',
        'zone_detail.every_30_minutes': 'Alle 30 Minuten',
        'zone_detail.every_hour': 'Jede Stunde',
        'zone_detail.public_ipv4': 'Öffentliche IPv4',
        'zone_detail.public_ipv6': 'Öffentliche IPv6',
        'zone_detail.target_hostname': 'Ziel-Hostname',
        'zone_detail.txt_value': 'TXT-Wert',
        'zone_detail.caa_value': 'CAA-Wert',
        'zone_detail.ptr_target': 'PTR-Ziel',
        'zone_detail.cf_value_label': '{0} für Cloudflare',
        'zone_detail.cf_value_hint': 'Dieser Wert wird für den Eintrag in Cloudflare verwendet (abweichend vom internen Wert in Technitium).',
        'zone_detail.requires_public_ip': 'Öffentliche IP für Cloudflare – deine interne IP wird nie übertragen. Gib eine öffentliche IP ein, um das Speichern zu aktivieren.',
        'zone_detail.example_ipv4': 'z. B. 203.0.113.10',
        'zone_detail.example_ipv6': 'z. B. 2001:db8::1',
        'zone_detail.example_target': 'z. B. target.example.com',
        'zone_detail.example_mail': 'z. B. mail.example.com',
        'zone_detail.example_txt': 'z. B. v=spf1 include:_spf.google.com ~all',
        'zone_detail.example_ns': 'z. B. ns1.cloudflare.com',
        'zone_detail.example_caa': 'z. B. 0 issue "letsencrypt.org"',
        'zone_detail.example_ptr': 'z. B. hostname.example.com',
        // Diagnosis
        'diagnose.title': 'Warum geht das nicht?',
        'diagnose.subtitle': 'Verfolge eine Domain durch Filter, Weiterleitung und Upstream-Server.',
        'diagnose.form.domain': 'Domain',
        'diagnose.form.domain_placeholder': 'beispiel.de',
        'diagnose.form.device': 'Gerät (optional)',
        'diagnose.form.device_placeholder': 'Alle Geräte',
        'diagnose.form.device_hint': 'Leer lassen, um alle Geräte zu prüfen.',
        'diagnose.form.type': 'Eintragstyp',
        'diagnose.device_detail.dhcp': 'DHCP-Lease',
        'diagnose.device_detail.auto': 'Erkannter Client',
        'diagnose.device_detail.client': 'AdGuard-Client',
        'diagnose.device_detail.client_id': 'AdGuard-Client-ID',
        'diagnose.form.submit': 'Diagnostizieren',
        'diagnose.form.running': 'Diagnose läuft…',
        'diagnose.invalid_domain': 'Bitte gib eine gültige Domain ein.',
        'diagnose.invalid_client': 'Bitte wähle ein gültiges Gerät.',
        'diagnose.invalid_type': 'Bitte wähle einen unterstützten Eintragstyp.',
        'diagnose.failed': 'Die Diagnose ist fehlgeschlagen. Bitte versuche es erneut.',
        'diagnose.loading': 'Daten werden gesammelt…',
        'diagnose.verdict.blocked': 'Durch einen Filter blockiert',
        'diagnose.verdict.blocked_desc': 'AdGuard Home hat diese Anfrage blockiert, bevor sie ins Internet ging.',
        'diagnose.verdict.blocked_cname_desc': 'Die Domain selbst ist erlaubt, verweist aber auf eine gesperrte Domain. AdGuard Home verwirft deshalb die Antwort.',
        'diagnose.verdict.rewritten': 'Durch einen Rewrite beantwortet',
        'diagnose.verdict.rewritten_desc': 'Ein DNS-Rewrite beantwortet diese Domain lokal, statt einen Upstream zu fragen.',
        'diagnose.verdict.safesearch': 'SafeSearch ist erzwungen',
        'diagnose.verdict.safesearch_desc': 'Suchmaschinen liefern gefilterte Ergebnisse, weil SafeSearch aktiv ist.',
        'diagnose.verdict.upstream_blocked': 'Vom Upstream blockiert',
        'diagnose.verdict.upstream_blocked_desc': 'Der Upstream antwortete mit 0.0.0.0 oder :: – das bedeutet meistens, dass er die Domain blockiert.',
        'diagnose.verdict.nxdomain': 'Diese Domain existiert nicht',
        'diagnose.verdict.nxdomain_desc': 'Der Upstream meldet NXDOMAIN. Prüfe die Schreibweise oder die DNS-Einträge.',
        'diagnose.verdict.no_data': 'Keine Einträge dieses Typs',
        'diagnose.verdict.no_data_desc': 'Die Domain existiert, hat aber keine Einträge des angefragten Typs.',
        'diagnose.verdict.resolve_failed': 'Die Abfrage ist fehlgeschlagen',
        'diagnose.verdict.resolve_failed_desc': 'Kein Upstream konnte die Anfrage beantworten. Prüfe die Upstream-Server und dein Netzwerk.',
        'diagnose.verdict.ok': 'DNS funktioniert',
        'diagnose.verdict.ok_desc': 'Der Name wird normal aufgelöst – DNS ist nicht die Ursache des Problems.',
        'diagnose.verdict.unknown': 'Nicht genug Informationen',
        'diagnose.verdict.unknown_desc': 'Einige Daten konnten nicht abgerufen werden, daher ist kein verlässliches Urteil möglich.',
        'diagnose.warning.title': 'Hinweise',
        'diagnose.warning.protection_paused': 'Der DNS-Schutz ist pausiert, daher greifen die Filter gerade nicht.',
        'diagnose.warning.filtering_disabled': 'Die Filterung ist global deaktiviert.',
        'diagnose.warning.client_filtering_disabled': 'Die Filterung ist für dieses Gerät deaktiviert.',
        'diagnose.warning.client_not_supported': 'Diese AdGuard-Version kann kein einzelnes Gerät prüfen (erforderlich ist v0.107.58 oder neuer).',
        'diagnose.warning.zone_not_forwarded': 'Eine Technitium-Zone passt zu dieser Domain, aber der gewählte Upstream zeigt nicht auf Technitium.',
        'diagnose.warning.zone_disabled': 'Die passende Technitium-Zone ist deaktiviert.',
        'diagnose.warning.adguard_unavailable': 'AdGuard Home war nicht erreichbar.',
        'diagnose.warning.filtering_unavailable': 'Der Filterstatus von AdGuard konnte nicht geladen werden.',
        'diagnose.warning.dns_config_unavailable': 'Die DNS-Konfiguration von AdGuard konnte nicht geladen werden.',
        'diagnose.warning.clients_unavailable': 'Die Client-Liste von AdGuard konnte nicht geladen werden.',
        'diagnose.warning.dhcp_unavailable': 'Der DHCP-Status von AdGuard konnte nicht geladen werden.',
        'diagnose.warning.technitium_unavailable': 'Technitium war nicht erreichbar.',
        'diagnose.warning.technitium_leases_unavailable': 'Die DHCP-Leases von Technitium konnten nicht geladen werden.',
        'diagnose.warning.filter_check_unavailable': 'Die Filterprüfung von AdGuard ist nicht verfügbar.',
        'diagnose.warning.cname_check_unavailable': 'CNAME-Ziele konnten nicht geprüft werden.',
        'diagnose.warning.querylog_unavailable': 'Das Abfrageprotokoll konnte nicht geladen werden.',
        'diagnose.warning.answer_unavailable': 'Es konnte keine Upstream-Antwort abgerufen werden.',
        'diagnose.step1_title': '1. Entscheidung',
        'diagnose.step1_desc': 'Was AdGuard Home für diese Domain entschieden hat.',
        'diagnose.step2_title': '2. Route',
        'diagnose.step2_desc': 'Welcher Upstream die Domain auflösen soll.',
        'diagnose.step3_title': '3. Antwort',
        'diagnose.step3_desc': 'Die echte Antwort des Upstream-Servers.',
        'diagnose.reason': 'Grund',
        'diagnose.matched_rule': 'Passende Regel',
        'diagnose.list': 'Filterliste',
        'diagnose.list_number': 'Liste #{0}',
        'diagnose.service': 'Blockierter Dienst',
        'diagnose.rewrite_target': 'Rewrite-Ziel',
        'diagnose.custom_rules': 'Eigene Regeln',
        'diagnose.blocked_cname': 'Blockiertes CNAME-Ziel',
        'diagnose.upstreams': 'Upstreams',
        'diagnose.no_upstreams': 'Für diese Domain ist kein Upstream konfiguriert.',
        'diagnose.rule_source': 'Regelquelle',
        'diagnose.source.client': 'Gerätespezifisch',
        'diagnose.source.global': 'Global',
        'diagnose.via_technitium': 'über Technitium',
        'diagnose.direct': 'direkt',
        'diagnose.zone': 'Technitium-Zone',
        'diagnose.no_zone': 'Keine passende Zone',
        'diagnose.zone_disabled': 'deaktiviert',
        'diagnose.rcode': 'Antwortcode',
        'diagnose.records': 'Einträge',
        'diagnose.no_records': 'Keine Einträge',
        'diagnose.answer_server': 'Antwort von',
        'diagnose.answer_time': 'Antwortzeit',
        'diagnose.answer_error': 'Die Upstream-Abfrage ist fehlgeschlagen: {0}',
        'diagnose.not_queried': 'Es wurde kein Upstream abgefragt (zum Beispiel, weil ein Rewrite die Domain beantwortet).',
        'diagnose.filter_unavailable': 'Die Filterprüfung ist nicht verfügbar.',
        'diagnose.no_filter_rule': 'Keine Sperrregel hat gegriffen.',
        'diagnose.recent_title': 'Letzte Abfragen',
        'diagnose.recent_desc': 'Die neuesten Abfrageprotokoll-Einträge für genau diese Domain.',
        'diagnose.recent_empty_title': 'Keine aktuellen Abfragen',
        'diagnose.recent_empty_desc': 'Wenn ein Gerät gewählt wurde und nichts protokolliert ist, nutzt es vielleicht einen anderen DNS-Server oder hat die Antwort aus dem Cache.',
        'diagnose.table.time': 'Zeit',
        'diagnose.table.client': 'Client',
        'diagnose.table.reason': 'Grund',
        'diagnose.table.upstream': 'Upstream',
        'diagnose.table.duration': 'Dauer',
        'diagnose.unblock_title': 'Diese Domain entsperren',
        'diagnose.unblock_scope': 'Geltungsbereich',
        'diagnose.scope_everyone': 'Alle Geräte',
        'diagnose.scope_device': 'Dieses Gerät',
        'diagnose.unblock_duration': 'Dauer',
        'diagnose.duration_1h': '1 Stunde',
        'diagnose.duration_permanent': 'Dauerhaft',
        'diagnose.unblock_submit': 'Entsperren',
        'diagnose.unblock_working': 'Wird entsperrt…',
        'diagnose.unblock_success': 'Die Domain wurde entsperrt.',
        'diagnose.unblock_permanent': 'Diese Ausnahme existiert bereits dauerhaft.',
        'diagnose.unblock_failed': 'Entsperren fehlgeschlagen.',
        'diagnose.unblocks_title': 'Aktive temporäre Freigaben',
        'diagnose.unblocks_empty': 'Es sind keine temporären Freigaben aktiv.',
        'diagnose.unblocks_everyone': 'Alle Geräte',
        'diagnose.unblocks_remaining': 'noch {0}',
        'diagnose.unblocks_minutes': '{0} Min.',
        'diagnose.unblocks_hours': '{0} Std.',
        'diagnose.unblocks_end': 'Jetzt beenden',
        'diagnose.unblocks_ended': 'Die Freigabe wurde beendet.',
        'diagnose.unblocks_end_failed': 'Die Freigabe konnte nicht beendet werden.',
        'diagnose.open_rewrites': 'DNS-Rewrites verwalten',
        'diagnose.verdict.zone_not_forwarded': 'AdGuard umgeht deine Technitium-Zone',
        'diagnose.verdict.zone_not_forwarded_desc': 'Technitium hat eine passende Zone, aber AdGuard Home fragt einen anderen Server. Einträge aus deiner Zone werden deshalb ignoriert. Lege eine Weiterleitungsregel zu Technitium an.',
        'diagnose.open_rules': 'Weiterleitungsregeln verwalten',
        'diagnose.reason.FilteredBlackList': 'Eine Blocklisten-Regel hat gegriffen.',
        'diagnose.reason.blocked_cname': 'Die Domain verweist auf ein gesperrtes CNAME-Ziel.',
        'diagnose.reason.FilteredSafeBrowsing': 'Safe Browsing hat die Domain eingestuft.',
        'diagnose.reason.FilteredParental': 'Die Kindersicherung hat die Domain blockiert.',
        'diagnose.reason.FilteredInvalid': 'Die Domain ist ungültig und wurde deshalb blockiert.',
        'diagnose.reason.FilteredBlockedService': 'Ein blockierter Dienst hat gegriffen.',
        'diagnose.reason.Rewrite': 'Ein DNS-Rewrite beantwortet diese Domain.',
        'diagnose.reason.RewriteEtcHosts': 'Ein Hosts-Datei-Rewrite beantwortet diese Domain.',
        'diagnose.reason.RewriteRule': 'Eine Rewrite-Regel beantwortet diese Domain.',
        'diagnose.reason.FilteredSafeSearch': 'SafeSearch ist erzwungen.',
        'diagnose.reason.NotFilteredNotFound': 'Keine Sperrregel hat gegriffen.',
        'diagnose.reason.NotFilteredWhiteList': 'Eine Ausnahmeregel erlaubt diese Domain.',
        'diagnose.reason.other': 'Der Filter meldet {0}.',
        // Forwarding rules & rewrites tabs
        'forwarding.tab_rules': 'Weiterleitungsregeln',
        'forwarding.tab_rewrites': 'DNS-Rewrites',
        'forwarding.rules_desc': 'Leite bestimmte Domains an eigene DNS-Server weiter.',
        'forwarding.add_rule': 'Regel hinzufügen',
        'forwarding.domains': 'Domains',
        'forwarding.domains_hint': 'Kommagetrennt. Nutze *.beispiel.de nur für Subdomains.',
        'forwarding.servers': 'DNS-Server',
        'forwarding.servers_hint': 'Kommagetrennt, zum Beispiel 1.1.1.1 oder dns-technitium:53.',
        'forwarding.no_rules': 'Keine Weiterleitungsregeln konfiguriert.',
        'forwarding.default_upstream': 'Standard-Upstreams',
        'forwarding.unqualified_names': 'Namen ohne Punkt',
        'forwarding.delete_rule_title': 'Weiterleitungsregel entfernen?',
        'forwarding.delete_rule_message': 'Die Regel {0} entfernen?',
        'forwarding.rule_added': 'Weiterleitungsregel hinzugefügt.',
        'forwarding.rule_deleted': 'Weiterleitungsregel entfernt.',
        'forwarding.rule_failed': 'Die Weiterleitungsregel konnte nicht gespeichert werden.',
        'forwarding.rule_exists': 'Diese Weiterleitungsregel existiert bereits.',
        'forwarding.rewrites_desc': 'Beantworte Domains lokal, statt einen Upstream zu fragen.',
        'forwarding.add_rewrite': 'Rewrite hinzufügen',
        'forwarding.rewrite_domain': 'Domain',
        'forwarding.rewrite_answer': 'Antwort',
        'forwarding.rewrite_type': 'Typ',
        'forwarding.rewrite_type_hint': 'Der Typ ergibt sich aus der Antwort (A, AAAA oder CNAME).',
        'forwarding.no_rewrites': 'Keine DNS-Rewrites konfiguriert.',
        'forwarding.delete_rewrite_title': 'DNS-Rewrite entfernen?',
        'forwarding.delete_rewrite_message': 'Den Rewrite für {0} entfernen?',
        'forwarding.rewrite_added': 'Rewrite hinzugefügt.',
        'forwarding.rewrite_deleted': 'Rewrite entfernt.',
        'forwarding.rewrite_failed': 'Der Rewrite konnte nicht gespeichert werden.',
        // Notifications
        'notifications.title': 'Benachrichtigungen',
        'notifications.description': 'Erhalte eine Nachricht, wenn neue Geräte auftauchen, ein Dienst ausfällt oder der DNS-Schutz pausiert ist. Die Nachrichten laufen im Hintergrund, auch wenn das Dashboard geschlossen ist.',
        'notifications.enabled': 'Benachrichtigungen aktivieren',
        'notifications.enabled_desc': 'Wenn aus, werden keine Nachrichten gesendet und keine Ereignisse beobachtet.',
        'notifications.language': 'Sprache der Nachrichten',
        'notifications.language_desc': 'Sprache der Benachrichtigungstexte, unabhängig von der Sprache des Dashboards.',
        'notifications.language_en': 'Englisch',
        'notifications.language_de': 'Deutsch',
        'notifications.hours': 'Schutz aus: warnen nach (Stunden)',
        'notifications.hours_desc': 'Warnung, wenn der DNS-Schutz so lange ausgeschaltet ist (1–72 Stunden).',
        'notifications.events_title': 'Ereignisse',
        'notifications.event_new_device': 'Neues Gerät',
        'notifications.event_new_device_desc': 'Ein Gerät taucht zum ersten Mal in den DHCP-Leases auf.',
        'notifications.event_backend_down': 'Backend nicht erreichbar',
        'notifications.event_backend_down_desc': 'AdGuard Home oder Technitium ist 3 Minuten lang nicht erreichbar.',
        'notifications.event_upstream_down': 'Upstream antwortet nicht',
        'notifications.event_upstream_down_desc': 'Ein Upstream-DNS-Server antwortet 5 Minuten lang nicht richtig.',
        'notifications.event_dyndns_error': 'DynDNS-Fehler',
        'notifications.event_dyndns_error_desc': 'Ein dynamischer DNS-Eintrag lässt sich 10 Minuten lang nicht aktualisieren.',
        'notifications.event_protection_paused': 'Schutz pausiert',
        'notifications.event_protection_paused_desc': 'Der DNS-Schutz bleibt länger als eingestellt ausgeschaltet.',
        'notifications.pending_count': 'Wartende Nachrichten: {0}',
        'notifications.pending_desc': 'Nachrichten werden bis zu 24 Stunden lang erneut versucht.',
        'notifications.channels_title': 'Kanäle',
        'notifications.ntfy': 'ntfy',
        'notifications.telegram': 'Telegram',
        'notifications.webhook': 'Webhook',
        'notifications.server_url': 'Server-URL',
        'notifications.topic': 'Topic',
        'notifications.ntfy_hint': 'Auf dem öffentlichen ntfy.sh-Server kann jeder mitlesen, der das Topic kennt. Nimm ein schwer zu erratendes Topic oder einen eigenen Server.',
        'notifications.token': 'Zugriffstoken (optional)',
        'notifications.chat_id': 'Chat-ID',
        'notifications.chat_id_hint': 'Schreibe deinem Bot zuerst eine Nachricht, sonst darf er dir nicht schreiben.',
        'notifications.telegram_hint': 'Erstelle in Telegram mit @BotFather einen Bot und trage dessen Token hier ein.',
        'notifications.bot_token': 'Bot-Token',
        'notifications.webhook_stored_at': 'Gespeicherter Server: {0}',
        'notifications.webhook_hint': 'Das Ereignis wird als JSON an deine URL gesendet.',
        'notifications.webhook_url': 'Webhook-URL',
        'notifications.webhook_secret': 'Signatur-Geheimnis (optional)',
        'notifications.webhook_signature_hint': 'Mit einem Geheimnis trägt jede Anfrage den Header X-Signature-256 (HMAC-SHA256 des Bodys).',
        'notifications.secret_stored': 'Gespeichert – leer lassen zum Behalten',
        'notifications.secret_placeholder': 'Noch nichts gespeichert',
        'notifications.remove_secret': 'Entfernen',
        'notifications.secret_will_remove': 'Wird beim Speichern entfernt.',
        'notifications.send_test': 'Test senden',
        'notifications.testing': 'Wird gesendet...',
        'notifications.test_success': 'Testnachricht gesendet.',
        'notifications.test_failed': 'Test fehlgeschlagen: {0}',
        'notifications.not_configured': 'Dieser Kanal ist noch nicht vollständig eingerichtet.',
        'notifications.save_first': 'Speichere zuerst deine Änderungen.',
        'notifications.save': 'Benachrichtigungen speichern',
        'notifications.saving': 'Wird gespeichert...',
        'notifications.saved': 'Benachrichtigungseinstellungen gespeichert.',
        'notifications.save_failed': 'Die Benachrichtigungseinstellungen konnten nicht gespeichert werden.',
        'notifications.loading': 'Benachrichtigungseinstellungen werden geladen...',
        'notifications.load_failed': 'Die Benachrichtigungseinstellungen konnten nicht geladen werden.',
        'notifications.last_success': 'Letzter Erfolg',
        'notifications.last_error': 'Letzter Fehler',
        'notifications.never': 'Nie',
        'notifications.active': 'Aktiv',
        'notifications.inactive': 'Inaktiv',
        'notifications.error.invalid_ntfy_url': 'Die ntfy-Server-URL muss eine gültige http(s)-URL ohne Zugangsdaten sein.',
        'notifications.error.invalid_ntfy_topic': 'Das ntfy-Topic darf nur Buchstaben, Ziffern, - und _ enthalten (1–64 Zeichen).',
        'notifications.error.invalid_telegram_token': 'Der Bot-Token ist ungültig. Er hat die Form 123456789:AA…',
        'notifications.error.invalid_telegram_chat': 'Die Chat-ID muss eine Zahl oder @kanalname sein.',
        'notifications.error.invalid_webhook_url': 'Die Webhook-URL muss eine gültige http(s)-URL ohne Zugangsdaten sein.',
        'notifications.error.invalid_hours': 'Die Pausenzeit muss zwischen 1 und 72 Stunden liegen.',
        'notifications.error.no_channel': 'Aktiviere mindestens einen Kanal, bevor du Benachrichtigungen einschaltest.',
    },
};
