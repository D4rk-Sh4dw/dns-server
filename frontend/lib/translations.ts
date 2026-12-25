export type Language = 'en' | 'de';

export type TranslationKeys =
    | 'overview.title'
    | 'nav.overview'
    | 'nav.group_overview'
    | 'nav.group_security'
    | 'nav.group_dns'
    | 'nav.group_network'
    | 'nav.group_system'
    | 'nav.live_stream'
    | 'nav.cache'
    | 'nav.topology'
    | 'nav.cloudflare'
    | 'nav.search'
    | 'nav.search_title'
    | 'nav.search_no_results'
    | 'nav.open_menu'
    | 'nav.close_menu'
    | 'nav.search_placeholder'
    | 'nav.main_menu'
    | 'security.time.days_ago_one'
    | 'cloudflare.time_days_ago_one'
    | 'dashboard.status_card_title'
    | 'dashboard.status_all_ok'
    | 'dashboard.status_problems'
    | 'dashboard.status_problems_one'
    | 'dashboard.status_unknown'
    | 'dashboard.status_unknown_one'
    | 'dashboard.status_details'
    | 'dashboard.status_problem_label'
    | 'dashboard.status_unknown_label'
    | 'dashboard.status_adguard'
    | 'dashboard.status_adguard_down'
    | 'dashboard.status_technitium_down'
    | 'dashboard.status_no_urgent'
    | 'dashboard.status_ok_label'
    | 'dashboard.status_all_good'
    | 'dashboard.status_notice_label'
    | 'dashboard.status_open_medium_incidents'
    | 'dashboard.status_open_medium_incidents_one'
    | 'dashboard.status_wazuh_devices'
    | 'dashboard.status_wazuh_devices_one'
    | 'dashboard.status_protection_off'
    | 'dashboard.status_technitium'
    | 'dashboard.status_open_incidents'
    | 'dashboard.status_open_incidents_one'
    | 'dashboard.status_new_devices'
    | 'dashboard.status_new_devices_one'
    | 'dashboard.status_wazuh'
    | 'dashboard.status_wazuh_down'
    | 'dashboard.chart_summary'
    | 'dashboard.not_checkable'
    | 'wazuh.device.port_sensitive'
    | 'wazuh.device.ports_col_port'
    | 'wazuh.device.ports_col_service'
    | 'wazuh.device.ports_col_process'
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
    | 'settings.opnsense_title'
    | 'settings.opnsense_hint'
    | 'settings.opnsense_url'
    | 'settings.opnsense_url_placeholder'
    | 'settings.opnsense_backend'
    | 'settings.opnsense_backend_kea'
    | 'settings.opnsense_backend_dnsmasq'
    | 'settings.opnsense_skip_ssl'
    | 'settings.opnsense_api_key'
    | 'settings.opnsense_api_secret'
    | 'settings.opnsense_secret_saved'
    | 'settings.opnsense_alias'
    | 'settings.opnsense_alias_placeholder'
    | 'settings.opnsense_alias_hint'
    | 'settings.opnsense_attacker_alias'
    | 'settings.opnsense_attacker_alias_placeholder'
    | 'settings.opnsense_attacker_alias_hint'
    | 'settings.opnsense_test'
    | 'settings.opnsense_testing'
    | 'settings.opnsense_test_success'
    | 'settings.opnsense_test_failed'
    | 'settings.opnsense_save'
    | 'settings.opnsense_saving'
    | 'settings.opnsense_saved'
    | 'settings.opnsense_save_failed'
    | 'settings.opnsense_loading'
    | 'settings.opnsense_load_failed'
    | 'settings.opnsense_note'
    | 'settings.opnsense_error.invalid_url'
    | 'settings.opnsense_error.invalid_backend'
    | 'settings.opnsense_error.invalid_alias'
    | 'settings.opnsense_error.alias_conflict'
    | 'settings.opnsense_error.opnsense_not_configured'
    | 'settings.opnsense_error.opnsense_unreachable'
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
    | 'zones.technitium_error'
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
    | 'notifications.error.no_channel'
    | 'notifications.event_security_incident'
    | 'notifications.event_security_incident_desc'
    | 'notifications.weekly_report.title'
    | 'notifications.weekly_report.desc'
    | 'notifications.weekly_report.enabled'
    | 'notifications.weekly_report.enabled_desc'
    | 'notifications.weekly_report.weekday'
    | 'notifications.weekly_report.weekday_0'
    | 'notifications.weekly_report.weekday_1'
    | 'notifications.weekly_report.weekday_2'
    | 'notifications.weekly_report.weekday_3'
    | 'notifications.weekly_report.weekday_4'
    | 'notifications.weekly_report.weekday_5'
    | 'notifications.weekly_report.weekday_6'
    | 'notifications.weekly_report.hour'
    | 'notifications.weekly_report.hour_desc'
    | 'notifications.weekly_report.timezone'
    | 'notifications.weekly_report.save'
    | 'notifications.weekly_report.saving'
    | 'notifications.weekly_report.saved'
    | 'notifications.weekly_report.save_failed'
    | 'notifications.weekly_report.preview'
    | 'notifications.weekly_report.previewing'
    | 'notifications.weekly_report.preview_failed'
    | 'notifications.weekly_report.send_now'
    | 'notifications.weekly_report.sending'
    | 'notifications.weekly_report.sent'
    | 'notifications.weekly_report.send_failed'
    | 'notifications.weekly_report.last_sent'
    | 'notifications.weekly_report.never_sent'
    | 'notifications.weekly_report.no_channels'
    // Security monitor
    | 'nav.security'
    | 'security.title'
    | 'security.subtitle'
    | 'security.load_failed'
    | 'security.tab_incidents'
    | 'security.tab_new_domains'
    | 'security.tab_audit'
    | 'security.tab_posture'
    | 'security.tab_settings'
    | 'security.time.seconds_ago'
    | 'security.time.minutes_ago'
    | 'security.time.hours_ago'
    | 'security.time.days_ago'
    | 'security.time.never'
    | 'security.value.yes'
    | 'security.value.no'
    | 'security.severity.high'
    | 'security.severity.medium'
    | 'security.severity.low'
    | 'security.incidents.open'
    | 'security.incidents.filter_status'
    | 'security.incidents.filter_severity'
    | 'security.incidents.filter_search'
    | 'security.incidents.search_placeholder'
    | 'security.incidents.status_open'
    | 'security.incidents.status_acknowledged'
    | 'security.incidents.status_all'
    | 'security.incidents.severity_all'
    | 'security.incidents.acknowledge'
    | 'security.incidents.acknowledged'
    | 'security.incidents.reopen'
    | 'security.incidents.mute_device'
    | 'security.incidents.mute_everywhere'
    | 'security.incidents.mute_everywhere_title'
    | 'security.incidents.mute_everywhere_message'
    | 'security.incidents.ack_all'
    | 'security.incidents.ack_all_title'
    | 'security.incidents.ack_all_message'
    | 'security.incidents.ack_all_toast'
    | 'security.incidents.acknowledged_toast'
    | 'security.incidents.reopened_toast'
    | 'security.incidents.muted_toast'
    | 'security.incidents.action_failed'
    | 'security.incidents.actions'
    | 'security.incidents.disable_ids_rule'
    | 'security.incidents.disable_ids_rule_title'
    | 'security.incidents.disable_ids_rule_message'
    | 'security.incidents.disable_ids_rule_toast'
    | 'security.incidents.block_remote'
    | 'security.incidents.block_dns'
    | 'security.incidents.block_internet'
    | 'security.incidents.opnsense_not_configured_reason'
    | 'security.incidents.attacker_alias_missing_reason'
    | 'security.ids_rules.title'
    | 'security.ids_rules.mode_detect'
    | 'security.ids_rules.mode_off'
    | 'security.ids_rules.mode_prevent'
    | 'security.ids_rules.mode_unknown'
    | 'security.ids_rules.empty'
    | 'security.ids_rules.reenable'
    | 'security.ids_rules.reapply'
    | 'security.ids_rules.current_enabled'
    | 'security.ids_rules.current_disabled'
    | 'security.ids_rules.current_unknown'
    | 'security.ids_rules.disabled_by'
    | 'security.ids_rules.load_failed'
    | 'security.ids_rules.reenabled_toast'
    | 'security.ids_rules.reapplied_toast'
    | 'security.ids_rules.action_failed'
    | 'security.ids_explain.malware.title'
    | 'security.ids_explain.malware.meaning'
    | 'security.ids_explain.malware.action'
    | 'security.ids_explain.coinminer.title'
    | 'security.ids_explain.coinminer.meaning'
    | 'security.ids_explain.coinminer.action'
    | 'security.ids_explain.phishing.title'
    | 'security.ids_explain.phishing.meaning'
    | 'security.ids_explain.phishing.action'
    | 'security.ids_explain.exploit.title'
    | 'security.ids_explain.exploit.meaning'
    | 'security.ids_explain.exploit.action'
    | 'security.ids_explain.exploit_kit.title'
    | 'security.ids_explain.exploit_kit.meaning'
    | 'security.ids_explain.exploit_kit.action'
    | 'security.ids_explain.web_attack.title'
    | 'security.ids_explain.web_attack.meaning'
    | 'security.ids_explain.web_attack.action'
    | 'security.ids_explain.web_client.title'
    | 'security.ids_explain.web_client.meaning'
    | 'security.ids_explain.web_client.action'
    | 'security.ids_explain.attack_response.title'
    | 'security.ids_explain.attack_response.meaning'
    | 'security.ids_explain.attack_response.action'
    | 'security.ids_explain.scan.title'
    | 'security.ids_explain.scan.meaning'
    | 'security.ids_explain.scan.action'
    | 'security.ids_explain.reputation.title'
    | 'security.ids_explain.reputation.meaning'
    | 'security.ids_explain.reputation.action'
    | 'security.ids_explain.tor.title'
    | 'security.ids_explain.tor.meaning'
    | 'security.ids_explain.tor.action'
    | 'security.ids_explain.dos.title'
    | 'security.ids_explain.dos.meaning'
    | 'security.ids_explain.dos.action'
    | 'security.ids_explain.dyn_dns.title'
    | 'security.ids_explain.dyn_dns.meaning'
    | 'security.ids_explain.dyn_dns.action'
    | 'security.ids_explain.abused_service.title'
    | 'security.ids_explain.abused_service.meaning'
    | 'security.ids_explain.abused_service.action'
    | 'security.ids_explain.adware.title'
    | 'security.ids_explain.adware.meaning'
    | 'security.ids_explain.adware.action'
    | 'security.ids_explain.policy.title'
    | 'security.ids_explain.policy.meaning'
    | 'security.ids_explain.policy.action'
    | 'security.ids_explain.info.title'
    | 'security.ids_explain.info.meaning'
    | 'security.ids_explain.info.action'
    | 'security.ids_explain.protocol.title'
    | 'security.ids_explain.protocol.meaning'
    | 'security.ids_explain.protocol.action'
    | 'security.ids_explain.retired.title'
    | 'security.ids_explain.retired.meaning'
    | 'security.ids_explain.retired.action'
    | 'security.ids_explain.decoder.title'
    | 'security.ids_explain.decoder.meaning'
    | 'security.ids_explain.decoder.action'
    | 'security.ids_explain.abuse_ch.title'
    | 'security.ids_explain.abuse_ch.meaning'
    | 'security.ids_explain.abuse_ch.action'
    | 'security.ids_explain.unknown.title'
    | 'security.ids_explain.unknown.meaning'
    | 'security.ids_explain.unknown.action'
    | 'security.ids_rule_info.title'
    | 'security.ids_rule_info.loading'
    | 'security.ids_rule_info.load_failed'
    | 'security.ids_rule_info.empty'
    | 'security.ids_rule_info.label_classtype'
    | 'security.ids_rule_info.label_severity'
    | 'security.ids_rule_info.label_confidence'
    | 'security.ids_rule_info.label_malware_family'
    | 'security.ids_rule_info.label_affected_product'
    | 'security.ids_rule_info.label_attack_target'
    | 'security.ids_rule_info.label_created'
    | 'security.ids_rule_info.label_updated'
    | 'security.ids_rule_info.label_cves'
    | 'security.ids_rule_info.label_references'
    | 'security.ids_rule_info.label_mitre'
    | 'security.incidents.last_seen'
    | 'security.incidents.event_count'
    | 'security.incidents.details'
    | 'security.incidents.diagnose'
    | 'security.incidents.empty_open'
    | 'security.incidents.empty_filtered'
    | 'security.incidents.empty_desc'
    | 'security.incidents.empty_incomplete'
    | 'security.incidents.load_failed'
    | 'security.incidents.monitor_off_title'
    | 'security.incidents.monitor_off_desc'
    | 'security.incidents.monitor_off_button'
    | 'security.incidents.not_running'
    | 'security.incidents.not_running_desc'
    | 'security.incidents.last_success'
    | 'security.incidents.last_error'
    | 'security.incidents.truncated'
    | 'security.incidents.mutes_title'
    | 'security.incidents.mute_any_subject'
    | 'security.incidents.mute_scope_everywhere'
    | 'security.incidents.mute_scope_device'
    | 'security.incidents.remove_mute'
    | 'security.incidents.mute_removed'
    | 'security.incidents.mute_remove_failed'
    | 'security.incident_type.malware'
    | 'security.incident_type.malware_hint'
    | 'security.incident_type.dnsBypass'
    | 'security.incident_type.dnsBypass_hint'
    | 'security.incident_type.dnsDirect'
    | 'security.incident_type.dnsDirect_hint'
    | 'security.incident_type.tunneling'
    | 'security.incident_type.tunneling_hint'
    | 'security.incident_type.queryAnomaly'
    | 'security.incident_type.queryAnomaly_hint'
    | 'security.incident_type.nxdomainAnomaly'
    | 'security.incident_type.nxdomainAnomaly_hint'
    | 'security.incident_type.quietDeviceNewDomain'
    | 'security.incident_type.quietDeviceNewDomain_hint'
    | 'security.incident_type.newDomainBurst'
    | 'security.incident_type.newDomainBurst_hint'
    | 'security.incident_type.ids'
    | 'security.incident_type.ids_hint'
    | 'security.incident_type.loginAttack'
    | 'security.incident_type.loginAttack_hint'
    | 'security.incident_type.newOpenPort'
    | 'security.incident_type.newOpenPort_hint'
    | 'security.incident_type.certificateExpiring'
    | 'security.incident_type.certificateExpiring_hint'
    | 'security.incident_type.newPortForward'
    | 'security.incident_type.newPortForward_hint'
    | 'security.incident_type.danglingDns'
    | 'security.incident_type.danglingDns_hint'
    | 'security.incident_type.newCertificate'
    | 'security.incident_type.newCertificate_hint'
    | 'security.incident_type.honeypotHit'
    | 'security.incident_type.honeypotHit_hint'
    | 'security.incident_type.syslogLogin'
    | 'security.incident_type.syslogLogin_hint'
    | 'security.incident_type.uploadSpike'
    | 'security.incident_type.uploadSpike_hint'
    | 'security.incident_type.wazuhFinding'
    | 'security.incident_type.wazuhFinding_hint'
    | 'security.incident_type.wazuhOffline'
    | 'security.incident_type.wazuhOffline_hint'
    | 'security.incident_type.wazuhNewPort'
    | 'security.incident_type.wazuhNewPort_hint'
    | 'security.incident_type.wazuhNewUser'
    | 'security.incident_type.wazuhNewUser_hint'
    | 'security.incident_type.wazuhExceptionRemoved'
    | 'security.incident_type.wazuhExceptionRemoved_hint'
    | 'security.detail.reason'
    | 'security.detail.transport'
    | 'security.detail.process'
    | 'security.detail.user'
    | 'security.detail.admin'
    | 'security.detail.count'
    | 'security.detail.sourceMasked'
    | 'security.detail.agent'
    | 'security.detail.agentId'
    | 'security.detail.level'
    | 'security.detail.ruleId'
    | 'security.detail.folder'
    | 'security.detail.example'
    | 'security.detail.lastSeen'
    | 'security.detail.hours'
    | 'security.detail.sender'
    | 'security.detail.service'
    | 'security.detail.bytes'
    | 'security.detail.median'
    | 'security.detail.day'
    | 'nav.sensors'
    | 'security.detail.source'
    | 'security.detail.category'
    | 'security.detail.blocked'
    | 'security.detail.uniqueSubdomains'
    | 'security.detail.txtShare'
    | 'security.detail.domains'
    | 'security.detail.knownDomains'
    | 'security.detail.current'
    | 'security.detail.usual'
    | 'security.detail.sid'
    | 'security.detail.action'
    | 'security.detail.remote'
    | 'security.detail.port'
    | 'security.detail.issuer'
    | 'security.detail.daysLeft'
    | 'security.detail.selfSigned'
    | 'security.detail.nameMatches'
    | 'security.detail.target'
    | 'security.detail.protocol'
    | 'security.detail.destinationPort'
    | 'security.detail.localPort'
    | 'security.detail.commonName'
    | 'security.detail.failures'
    | 'security.domains.learning'
    | 'security.domains.off_title'
    | 'security.domains.off_desc'
    | 'security.domains.monitor_off_title'
    | 'security.domains.monitor_off_desc'
    | 'security.domains.open_settings'
    | 'security.domains.search'
    | 'security.domains.count'
    | 'security.domains.col_domain'
    | 'security.domains.col_device'
    | 'security.domains.col_first_seen'
    | 'security.domains.empty'
    | 'security.domains.empty_filtered'
    | 'security.domains.load_failed'
    | 'security.audit.note'
    | 'security.audit.col_time'
    | 'security.audit.col_user'
    | 'security.audit.col_ip'
    | 'security.audit.col_action'
    | 'security.audit.col_result'
    | 'security.audit.col_summary'
    | 'security.audit.result_ok'
    | 'security.audit.result_failed'
    | 'security.audit.empty'
    | 'security.audit.load_failed'
    | 'security.audit.summary.action'
    | 'security.audit.summary.setting'
    | 'security.audit.summary.enabled'
    | 'security.audit.summary.domain'
    | 'security.audit.summary.name'
    | 'security.audit.summary.zone'
    | 'security.audit.summary.type'
    | 'security.audit.summary.ip'
    | 'security.audit.summary.mac'
    | 'security.audit.summary.hostname'
    | 'security.audit.summary.answer'
    | 'security.audit.summary.rule'
    | 'security.audit.summary.url'
    | 'security.audit.summary.whitelist'
    | 'security.audit.summary.protection'
    | 'security.audit.summary.duration'
    | 'security.audit.summary.durationMinutes'
    | 'security.audit.summary.filterUrl'
    | 'security.audit.summary.interval'
    | 'security.audit.summary.id'
    | 'security.audit.summary.scope'
    | 'security.audit.summary.otherFields'
    | 'security.audit.summary.incidentId'
    | 'security.audit.summary.sid'
    | 'security.audit.summary.attackerAlias'
    | 'security.audit.action.adguard.cache_clear'
    | 'security.audit.action.adguard.client'
    | 'security.audit.action.adguard.config'
    | 'security.audit.action.adguard.dhcp'
    | 'security.audit.action.adguard.filtering'
    | 'security.audit.action.adguard.forward_rule'
    | 'security.audit.action.adguard.import'
    | 'security.audit.action.adguard.predefined_lists'
    | 'security.audit.action.adguard.protection'
    | 'security.audit.action.adguard.querylog'
    | 'security.audit.action.adguard.rewrite'
    | 'security.audit.action.adguard.services'
    | 'security.audit.action.adguard.services_schedule'
    | 'security.audit.action.auth.login'
    | 'security.audit.action.auth.login_failed'
    | 'security.audit.action.cache.update'
    | 'security.audit.action.cloudflare.record'
    | 'security.audit.action.cloudflare.zone'
    | 'security.audit.action.diagnose.unblock'
    | 'security.audit.action.import.adguard'
    | 'security.audit.action.opnsense.config'
    | 'security.audit.action.security.config'
    | 'security.audit.action.security.incidents'
    | 'security.audit.action.security.mutes'
    | 'security.audit.action.security.ids_rule'
    | 'security.audit.action.security.ids_rule_enable'
    | 'security.audit.action.system.backup'
    | 'security.audit.action.system.cloudflare_config'
    | 'security.audit.action.system.dyndns'
    | 'security.audit.action.system.notifications'
    | 'security.audit.action.system.restore'
    | 'security.audit.action.technitium.dhcp_scope'
    | 'security.audit.action.technitium.record'
    | 'security.audit.action.technitium.zone'
    | 'security.audit.action.zones.zone'
    | 'security.posture.all_ok'
    | 'security.posture.problem_count'
    | 'security.posture.empty'
    | 'security.posture.load_failed'
    | 'security.posture.variables'
    | 'security.posture.stale_filters'
    | 'security.posture.unknown_hint'
    | 'security.posture.status_ok'
    | 'security.posture.status_warning'
    | 'security.posture.status_critical'
    | 'security.posture.status_unknown'
    | 'security.posture.check.defaultPassword'
    | 'security.posture.check.weakPassword'
    | 'security.posture.check.authSecret'
    | 'security.posture.check.authDisabled'
    | 'security.posture.check.protection'
    | 'security.posture.check.safeBrowsing'
    | 'security.posture.check.threatList'
    | 'security.posture.check.filterAge'
    | 'security.posture.check.queryLog'
    | 'security.posture.check.dnssec'
    | 'security.posture.check.opnsenseTls'
    | 'security.posture.fix.defaultPassword'
    | 'security.posture.fix.weakPassword'
    | 'security.posture.fix.authSecret'
    | 'security.posture.fix.authDisabled'
    | 'security.posture.fix.protection'
    | 'security.posture.fix.safeBrowsing'
    | 'security.posture.fix.threatList'
    | 'security.posture.fix.filterAge'
    | 'security.posture.fix.queryLog'
    | 'security.posture.fix.dnssec'
    | 'security.posture.fix.opnsenseTls'
    | 'security.settings.monitor_title'
    | 'security.settings.enabled'
    | 'security.settings.enabled_desc'
    | 'security.settings.detectors_title'
    | 'security.settings.opnsense_ok'
    | 'security.settings.opnsense_error'
    | 'security.settings.opnsense_unconfigured'
    | 'security.settings.opnsense_hint'
    | 'security.settings.limits_title'
    | 'security.settings.learning_days'
    | 'security.settings.learning_days_hint'
    | 'security.settings.quiet_limit'
    | 'security.settings.quiet_limit_hint'
    | 'security.settings.burst_threshold'
    | 'security.settings.burst_threshold_hint'
    | 'security.settings.retention_days'
    | 'security.settings.retention_days_hint'
    | 'security.settings.notify_severity'
    | 'security.settings.notify_severity_hint'
    | 'security.settings.ignored_ips'
    | 'security.settings.ignored_ips_hint'
    | 'security.settings.save'
    | 'security.settings.saving'
    | 'security.settings.saved'
    | 'security.settings.save_failed'
    | 'security.settings.load_failed'
    | 'security.settings.turn_off_title'
    | 'security.settings.turn_off_message'
    | 'security.settings.turn_off_confirm'
    | 'security.settings.turn_off_new_domains_title'
    | 'security.settings.turn_off_new_domains_message'
    | 'security.settings.error.invalid_learning_days'
    | 'security.settings.error.invalid_quiet_limit'
    | 'security.settings.error.invalid_burst_threshold'
    | 'security.settings.error.invalid_retention'
    | 'security.settings.error.invalid_severity'
    | 'security.settings.error.invalid_ip'
    | 'security.detector.malware'
    | 'security.detector.malware_desc'
    | 'security.detector.bypass'
    | 'security.detector.bypass_desc'
    | 'security.detector.tunneling'
    | 'security.detector.tunneling_desc'
    | 'security.detector.anomaly'
    | 'security.detector.anomaly_desc'
    | 'security.detector.newDomains'
    | 'security.detector.newDomains_desc'
    | 'security.detector.opnsenseIds'
    | 'security.detector.opnsenseIds_desc'
    | 'security.detector.opnsenseFirewall'
    | 'security.detector.opnsenseFirewall_desc'
    // Devices & manual blocks
    | 'nav.devices'
    | 'nav.exposure'
    | 'security.tab_blocks'
    | 'security.tab_automation'
    | 'security.tab_port_scans'
    | 'security.audit.action.portScan.config'
    | 'security.port_scans.dry_run_banner'
    | 'security.port_scans.monitor_off'
    | 'security.port_scans.source_unconfigured'
    | 'security.port_scans.source_error'
    | 'security.port_scans.config_disabled'
    | 'security.port_scans.settings_title'
    | 'security.port_scans.enabled'
    | 'security.port_scans.enabled_hint'
    | 'security.port_scans.min_ports'
    | 'security.port_scans.min_ports_hint'
    | 'security.port_scans.window_minutes'
    | 'security.port_scans.window_minutes_hint'
    | 'security.port_scans.exceptions'
    | 'security.port_scans.exceptions_hint'
    | 'security.port_scans.save'
    | 'security.port_scans.saved'
    | 'security.port_scans.save_failed'
    | 'security.port_scans.load_failed'
    | 'security.port_scans.counts_title'
    | 'security.port_scans.count_hour'
    | 'security.port_scans.count_day'
    | 'security.port_scans.col_address'
    | 'security.port_scans.col_status'
    | 'security.port_scans.col_ports'
    | 'security.port_scans.col_first_seen'
    | 'security.port_scans.col_last_seen'
    | 'security.port_scans.empty'
    | 'security.port_scans.status_wouldBlock'
    | 'security.port_scans.status_limit'
    | 'security.port_scans.status_protected'
    | 'security.port_scans.reason_exception'
    | 'security.port_scans.reason_ignored'
    | 'security.port_scans.reason_admin'
    | 'security.port_scans.reason_admins_unavailable'
    | 'security.port_scans.error_invalid_config'
    | 'security.port_scans.error_invalid_enabled'
    | 'security.port_scans.error_invalid_min_ports'
    | 'security.port_scans.error_invalid_window'
    | 'security.port_scans.error_invalid_exceptions'
    | 'security.port_scans.error_unknown_field'
    | 'wazuh.response.block_ip'
    | 'wazuh.response.lock_user'
    | 'wazuh.response.duration'
    | 'wazuh.response.duration_60'
    | 'wazuh.response.duration_480'
    | 'wazuh.response.duration_1440'
    | 'wazuh.response.confirm_title'
    | 'wazuh.response.confirm_block'
    | 'wazuh.response.confirm_lock'
    | 'wazuh.response.private_warning'
    | 'wazuh.response.private_confirm'
    | 'wazuh.response.handed_over'
    | 'wazuh.response.failed'
    | 'wazuh.response.note'
    | 'security.blocks.wazuh_title'
    | 'security.blocks.wazuh_empty'
    | 'security.blocks.wazuh_sent'
    | 'security.blocks.wazuh_pending'
    | 'security.blocks.wazuh_error'
    | 'security.blocks.wazuh_remaining'
    | 'security.blocks.wazuh_block_ip'
    | 'security.blocks.wazuh_lock'
    | 'security.blocks.wazuh_note'
    | 'security.automation.state_off'
    | 'security.automation.state_on'
    | 'security.automation.master_hint'
    | 'security.automation.enable'
    | 'security.automation.disable'
    | 'security.automation.enable_confirm'
    | 'security.automation.disable_confirm'
    | 'security.automation.no_rules'
    | 'security.automation.rules_title'
    | 'security.automation.add_rule'
    | 'security.automation.edit'
    | 'security.automation.delete'
    | 'security.automation.delete_confirm'
    | 'security.automation.dry_run'
    | 'security.automation.active'
    | 'security.automation.activate'
    | 'security.automation.activate_confirm'
    | 'security.automation.deactivate'
    | 'security.automation.emergency'
    | 'security.automation.emergency_confirm'
    | 'security.automation.emergency_done'
    | 'security.automation.next_allowed'
    | 'security.automation.log_empty'
    | 'security.automation.log_dry_run'
    | 'security.automation.log_applied'
    | 'security.automation.log_refused'
    | 'security.automation.log_limit'
    | 'security.automation.log_unknown'
    | 'security.automation.log_error'
    | 'security.automation.log_started'
    | 'security.automation.action_device_internet'
    | 'security.automation.action_device_dns'
    | 'security.automation.action_remote_ip'
    | 'security.automation.action_wazuh_block_ip'
    | 'security.automation.sentence'
    | 'security.automation.duration_60'
    | 'security.automation.duration_480'
    | 'security.automation.duration_1440'
    | 'security.automation.form_name'
    | 'security.automation.form_types'
    | 'security.automation.form_severity'
    | 'security.automation.form_action'
    | 'security.automation.form_device'
    | 'security.automation.form_subject'
    | 'security.automation.form_duration'
    | 'security.automation.form_save'
    | 'security.automation.form_cancel'
    | 'security.automation.save_failed'
    | 'security.automation.load_failed'
    | 'security.automation.account_lock_note'
    | 'security.automation.all_devices'
    | 'security.automation.log_title'
    | 'security.automation.emergency_failed'
    | 'security.automation.error_invalid_enabled'
    | 'security.automation.error_invalid_rules'
    | 'security.automation.error_too_many_rules'
    | 'security.automation.error_duplicate_rule_id'
    | 'security.automation.error_invalid_rule'
    | 'security.automation.error_invalid_action'
    | 'security.automation.error_invalid_types'
    | 'security.automation.error_invalid_severity'
    | 'security.automation.error_invalid_device'
    | 'security.automation.error_invalid_subject'
    | 'security.automation.error_invalid_duration'
    | 'security.automation.error_invalid_combination'
    | 'security.automation.error_new_rule_not_dry_run'
    | 'security.automation.error_unknown_rule_id'
    | 'security.automation.error_activation_not_confirmed'
    | 'security.automation.error_unknown_field'
    | 'security.automation.error_unknown_rule_field'
    | 'security.automation.error_rules_file_invalid'
    | 'security.automation.log_reason_invalid_kind'
    | 'security.automation.log_reason_invalid_target'
    | 'security.automation.log_reason_invalid_duration'
    | 'security.automation.log_reason_unknown_device'
    | 'security.automation.log_reason_no_addresses'
    | 'security.automation.log_reason_not_configured'
    | 'security.automation.log_reason_allowlist_mode'
    | 'security.automation.log_reason_already_blocked'
    | 'security.automation.log_reason_already_blocked_elsewhere'
    | 'security.automation.log_reason_protected_device'
    | 'security.automation.log_reason_requester_unknown'
    | 'security.automation.log_reason_backend_failed'
    | 'security.automation.log_reason_protection_unavailable'
    | 'security.automation.log_reason_invalid_action'
    | 'security.automation.log_reason_invalid_index'
    | 'security.automation.log_reason_invalid_id'
    | 'security.automation.log_reason_finding_not_found'
    | 'security.automation.log_reason_finding_too_old'
    | 'security.automation.log_reason_agent_not_found'
    | 'security.automation.log_reason_agent_inactive'
    | 'security.automation.log_reason_agent_version'
    | 'security.automation.log_reason_invalid_address'
    | 'security.automation.log_reason_protected_address'
    | 'security.automation.log_reason_private_requires_confirm'
    | 'security.automation.log_reason_invalid_user'
    | 'security.automation.log_reason_unknown_user'
    | 'security.automation.log_reason_system_account'
    | 'security.automation.log_reason_last_admin'
    | 'security.automation.log_reason_inventory_unknown'
    | 'security.automation.log_reason_duplicate'
    | 'security.automation.log_reason_rate_limited'
    | 'security.automation.log_reason_no_finding'
    | 'security.automation.log_reason_limit_reached'
    | 'security.automation.log_reason_unconfirmed'
    | 'security.automation.log_reason_write_failed'
    | 'security.automation.log_reason_unknown'
    | 'security.blocks.wazuh_unknown'
    | 'devices.title'
    | 'devices.subtitle'
    | 'devices.load_failed'
    | 'devices.search'
    | 'devices.search_placeholder'
    | 'devices.filter_approval'
    | 'devices.approval_new'
    | 'devices.approval_approved'
    | 'devices.approval_rejected'
    | 'devices.filter_type'
    | 'devices.count'
    | 'devices.empty'
    | 'devices.empty_filtered'
    | 'devices.approve_all'
    | 'devices.approve_all_title'
    | 'devices.approve_all_message'
    | 'devices.approve_all_toast'
    | 'devices.approve_failed'
    | 'devices.col_name'
    | 'devices.col_type'
    | 'devices.col_vendor'
    | 'devices.col_ip'
    | 'devices.col_last_seen'
    | 'devices.col_approval'
    | 'devices.col_incidents'
    | 'devices.badge_dns'
    | 'devices.badge_internet'
    | 'devices.incidents_none'
    | 'devices.incidents_count'
    | 'devices.random_mac_hint'
    | 'devices.detail_title'
    | 'devices.field_custom_name'
    | 'devices.field_type'
    | 'devices.field_owner'
    | 'devices.field_notes'
    | 'devices.field_approval'
    | 'devices.field_mac'
    | 'devices.field_addresses'
    | 'devices.field_first_seen'
    | 'devices.field_sources'
    | 'devices.type_none'
    | 'devices.save'
    | 'devices.saved'
    | 'devices.save_failed'
    | 'devices.delete'
    | 'devices.delete_title'
    | 'devices.delete_message'
    | 'devices.deleted'
    | 'devices.delete_failed'
    | 'devices.delete_blocked_hint'
    | 'devices.blocks_title'
    | 'devices.blocks_empty'
    | 'devices.open_device'
    | 'devices.unblock'
    | 'devices.unblocked'
    | 'devices.unblock_failed'
    | 'devices.address_last_seen'
    | 'devices.address_never'
    | 'devices.sources_none'
    | 'devices.source.adguard'
    | 'devices.source.technitium'
    | 'devices.source.opnsense'
    | 'devices.source.arp'
    | 'devices.source.dns'
    | 'devices.type.computer'
    | 'devices.type.phone'
    | 'devices.type.tablet'
    | 'devices.type.tv'
    | 'devices.type.iot'
    | 'devices.type.camera'
    | 'devices.type.printer'
    | 'devices.type.server'
    | 'devices.type.network'
    | 'devices.type.console'
    | 'devices.type.other'
    | 'devices.error_unknown_device'
    | 'devices.error_invalid_custom_name'
    | 'devices.error_invalid_owner'
    | 'devices.error_invalid_notes'
    | 'devices.error_invalid_type'
    | 'devices.error_invalid_approval'
    | 'devices.error_generic'
    | 'blocks.create_domain'
    | 'blocks.create_dns'
    | 'blocks.create_internet'
    | 'blocks.create_remote'
    | 'blocks.explain_domain'
    | 'blocks.explain_dns'
    | 'blocks.explain_internet'
    | 'blocks.explain_remote'
    | 'blocks.target'
    | 'blocks.duration'
    | 'blocks.duration_1h'
    | 'blocks.duration_8h'
    | 'blocks.duration_24h'
    | 'blocks.duration_until_lifted'
    | 'blocks.created'
    | 'blocks.internet_off'
    | 'blocks.internet_off_link'
    | 'blocks.remote_off'
    | 'blocks.kind_domain'
    | 'blocks.kind_deviceDns'
    | 'blocks.kind_deviceInternet'
    | 'blocks.kind_remoteIp'
    | 'blocks.state_active'
    | 'blocks.state_applying'
    | 'blocks.state_remove_failed'
    | 'blocks.state_awaiting_address'
    | 'blocks.state_expired'
    | 'blocks.remaining_forever'
    | 'blocks.remaining_minutes'
    | 'blocks.remaining_hours'
    | 'blocks.remaining_days'
    | 'blocks.empty'
    | 'blocks.empty_automation_on'
    | 'blocks.automation_by'
    | 'blocks.load_failed'
    | 'blocks.count'
    | 'blocks.col_kind'
    | 'blocks.col_target'
    | 'blocks.col_created_by'
    | 'blocks.col_since'
    | 'blocks.col_remaining'
    | 'blocks.col_state'
    | 'blocks.unblock'
    | 'blocks.unblock_title'
    | 'blocks.unblock_message'
    | 'blocks.unblocked'
    | 'blocks.unblock_failed'
    | 'blocks.error_invalid_kind'
    | 'blocks.error_invalid_target'
    | 'blocks.error_invalid_target_remote'
    | 'blocks.error_invalid_duration'
    | 'blocks.error_unknown_device'
    | 'blocks.error_no_addresses'
    | 'blocks.error_not_configured'
    | 'blocks.error_allowlist_mode'
    | 'blocks.error_already_blocked'
    | 'blocks.error_already_blocked_elsewhere'
    | 'blocks.error_protected_device'
    | 'blocks.error_requester_unknown'
    | 'blocks.error_backend_failed'
    | 'blocks.error_protection_unavailable'
    | 'blocks.error_not_found'
    | 'blocks.error_block_file_invalid'
    | 'blocks.error_unknown_block'
    | 'blocks.error_unknown'
    | 'nav.wazuh'
    | 'wazuh.title'
    | 'wazuh.subtitle'
    | 'wazuh.docs_link'
    | 'wazuh.intro_title'
    | 'wazuh.intro_text'
    | 'wazuh.requirements'
    | 'wazuh.requirements_hint'
    | 'wazuh.not_configured'
    | 'wazuh.tab_overview'
    | 'wazuh.tab_vulnerabilities'
    | 'wazuh.tab_storage'
    | 'wazuh.tab_add'
    | 'wazuh.tab_monitoring'
    | 'wazuh.tab_connection'
    | 'wazuh.devices.upgrade_unsupported'
    | 'wazuh.devices.groups_unavailable'
    | 'wazuh.devices.outdated_unavailable'
    | 'wazuh.health.quiet_agents'
    | 'wazuh.error.locked_source'
    | 'wazuh.error.protected_integration'
    | 'wazuh.error.count_changed'
    | 'wazuh.error.upgrade_unsupported'
    | 'wazuh.sources.protected_warning'
    | 'wazuh.storage.family_rules'
    | 'wazuh.storage.retention_current'
    | 'wazuh.storage.retention_failed'
    | 'wazuh.storage.retention_skipped_disk'
    | 'wazuh.storage.retention_still_running'
    | 'wazuh.storage.retention_partial'
    | 'wazuh.sources.pending'
    | 'wazuh.error.retention_running'
    | 'wazuh.error.cancel_failed'
    | 'wazuh.tab_devices'
    | 'wazuh.tab_sources'
    | 'dashboard.status_wazuh_health'
    | 'dashboard.status_wazuh_health_down'
    | 'security.incident_type.wazuhHealth'
    | 'security.incident_type.wazuhHealth_hint'
    | 'security.incident_type.containerLoop'
    | 'security.incident_type.containerLoop_hint'
    | 'security.incident_type.diskSpace'
    | 'security.incident_type.diskSpace_hint'
    | 'security.detail.perHour'
    | 'security.detail.mount'
    | 'security.detail.usedPercent'
    | 'security.detail.daysUntilFull'
    | 'security.detail.topContainer'
    | 'security.detail.topCount'
    | 'security.detail.kind'
    | 'security.detail.containersKnown'
    | 'security.detail.containers'
    | 'wazuh.ops.title'
    | 'wazuh.ops.unavailable'
    | 'wazuh.ops.no_data'
    | 'wazuh.ops.checked'
    | 'wazuh.ops.feature.docker'
    | 'wazuh.ops.feature.fileIntegrity'
    | 'wazuh.ops.feature.inventory'
    | 'wazuh.ops.feature.rootkit'
    | 'wazuh.ops.feature.configCheck'
    | 'wazuh.ops.status.delivering'
    | 'wazuh.ops.status.silent'
    | 'wazuh.ops.status.unknown'
    | 'wazuh.ops.status.off'
    | 'wazuh.ops.status.not_applicable'
    | 'wazuh.ops.reason.source_off'
    | 'wazuh.ops.reason.source_unknown'
    | 'wazuh.ops.reason.python_module_missing'
    | 'wazuh.ops.reason.no_data'
    | 'wazuh.ops.reason.no_state'
    | 'wazuh.ops.reason.check_unavailable'
    | 'wazuh.ops.next.source_off'
    | 'wazuh.ops.next.python_module_missing'
    | 'wazuh.ops.next.source_unknown'
    | 'wazuh.ops.next.no_data'
    | 'wazuh.ops.next.no_state'
    | 'wazuh.ops.next.check_unavailable'
    | 'wazuh.ops.enable_docker_source'
    | 'wazuh.ops.enable_docker_source_confirm'
    | 'wazuh.ops.enable_docker_source_done'
    | 'wazuh.ops.enable_docker_source_failed'
    | 'wazuh.ops.copy'
    | 'wazuh.ops.copy_command'
    | 'wazuh.ops.storage_title'
    | 'wazuh.ops.storage_empty'
    | 'wazuh.ops.storage_warn'
    | 'wazuh.ops.storage_network'
    | 'wazuh.ops.storage_local'
    | 'wazuh.ops.days_until_full'
    | 'wazuh.ops.forecast_unknown'
    | 'wazuh.ops.container_title'
    | 'wazuh.ops.container_active'
    | 'wazuh.ops.container_per_hour'
    | 'wazuh.ops.container_top'
    | 'wazuh.ops.container_unknown_top'
    | 'wazuh.ops.container_find_intro'
    | 'wazuh.ops.monitoring_title'
    | 'wazuh.ops.monitoring_intro'
    | 'wazuh.ops.overview_disk_line'
    | 'wazuh.ops.overview_container_line'
    | 'wazuh.ops.overview_silent_line'
    | 'wazuh.device.tab_storage'
    | 'wazuh.device.tab_monitoring'
    | 'wazuh.todo.silent_monitoring'
    | 'wazuh.todo.silent_monitoring_how'
    | 'wazuh.error.invalid_agent_id'
    | 'wazuh.error.invalid_group'
    | 'wazuh.error.manager_agent'
    | 'wazuh.error.agent_not_found'
    | 'wazuh.error.group_not_found'
    | 'wazuh.error.group_protected'
    | 'wazuh.error.group_not_empty'
    | 'wazuh.error.not_outdated'
    | 'wazuh.error.already_member'
    | 'wazuh.error.not_member'
    | 'wazuh.error.group_exists'
    | 'wazuh.error.not_supported'
    | 'wazuh.error.not_verified'
    | 'wazuh.error.invalid_retention'
    | 'wazuh.error.invalid_index'
    | 'wazuh.error.disk_full'
    | 'wazuh.health.title'
    | 'wazuh.health.manager'
    | 'wazuh.health.indexer'
    | 'wazuh.health.disk'
    | 'wazuh.health.growth'
    | 'wazuh.health.growth_too_few'
    | 'wazuh.health.days_until_full'
    | 'wazuh.health.rules'
    | 'wazuh.health.rules_ok'
    | 'wazuh.health.rules_behind'
    | 'wazuh.health.last_event'
    | 'wazuh.health.unavailable'
    | 'wazuh.health.state_ok'
    | 'wazuh.health.state_info'
    | 'wazuh.health.state_warn'
    | 'wazuh.health.state_problem'
    | 'wazuh.health.state_unknown'
    | 'wazuh.health.disk_used'
    | 'wazuh.health.yellow_note'
    | 'wazuh.health.checked'
    | 'wazuh.devices.title'
    | 'wazuh.devices.desc'
    | 'wazuh.devices.restart'
    | 'wazuh.devices.restart_confirm'
    | 'wazuh.devices.restart_done'
    | 'wazuh.devices.upgrade'
    | 'wazuh.devices.upgrade_confirm'
    | 'wazuh.devices.upgrade_started'
    | 'wazuh.devices.upgrade_waiting'
    | 'wazuh.devices.upgrade_done'
    | 'wazuh.devices.outdated'
    | 'wazuh.devices.remove'
    | 'wazuh.devices.remove_confirm'
    | 'wazuh.devices.remove_type_hint'
    | 'wazuh.devices.remove_uninstall'
    | 'wazuh.devices.remove_done'
    | 'wazuh.devices.groups_title'
    | 'wazuh.devices.groups_desc'
    | 'wazuh.devices.create_group'
    | 'wazuh.devices.create_group_hint'
    | 'wazuh.devices.delete_group'
    | 'wazuh.devices.delete_group_confirm'
    | 'wazuh.devices.delete_group_type_hint'
    | 'wazuh.devices.add_to_group'
    | 'wazuh.devices.remove_from_group'
    | 'wazuh.devices.multi_group_note'
    | 'wazuh.devices.loading'
    | 'wazuh.devices.no_devices'
    | 'wazuh.devices.prev'
    | 'wazuh.devices.next'
    | 'wazuh.devices.page'
    | 'wazuh.devices.version'
    | 'wazuh.devices.group'
    | 'wazuh.devices.load_failed'
    | 'wazuh.sources.title'
    | 'wazuh.sources.desc'
    | 'wazuh.sources.suggested'
    | 'wazuh.sources.search_placeholder'
    | 'wazuh.sources.search_hint'
    | 'wazuh.sources.locked'
    | 'wazuh.sources.needs_localfile'
    | 'wazuh.sources.docs_link'
    | 'wazuh.sources.enabled'
    | 'wazuh.sources.disabled'
    | 'wazuh.sources.toggle_failed'
    | 'wazuh.sources.load_failed'
    | 'wazuh.sources.no_results'
    | 'wazuh.sources.category'
    | 'wazuh.storage.title'
    | 'wazuh.storage.desc'
    | 'wazuh.storage.family_findings'
    | 'wazuh.storage.family_events'
    | 'wazuh.storage.family_inventories'
    | 'wazuh.storage.family_old'
    | 'wazuh.storage.family_other'
    | 'wazuh.storage.total'
    | 'wazuh.storage.old_title'
    | 'wazuh.storage.old_none'
    | 'wazuh.storage.delete_old'
    | 'wazuh.storage.delete_confirm'
    | 'wazuh.storage.delete_type_hint'
    | 'wazuh.storage.delete_done'
    | 'wazuh.storage.retention_title'
    | 'wazuh.storage.retention_desc'
    | 'wazuh.storage.retention_days'
    | 'wazuh.storage.retention_preview'
    | 'wazuh.storage.retention_preview_count'
    | 'wazuh.storage.retention_saved'
    | 'wazuh.storage.retention_never'
    | 'wazuh.storage.retention_last_run'
    | 'wazuh.storage.retention_disk_note'
    | 'wazuh.storage.load_failed'
    | 'wazuh.storage.unavailable'
    | 'wazuh.features.group'
    | 'wazuh.features.group_hint'
    | 'wazuh.features.multi_group'
    | 'wazuh.load_failed'
    | 'wazuh.save_failed'
    | 'wazuh.save'
    | 'wazuh.saving'
    | 'wazuh.saved'
    | 'wazuh.test'
    | 'wazuh.testing'
    | 'wazuh.test_ok'
    | 'wazuh.test_failed'
    | 'wazuh.refresh'
    | 'wazuh.setup.step1_title'
    | 'wazuh.setup.step1_desc'
    | 'wazuh.setup.step2_title'
    | 'wazuh.setup.step2_desc'
    | 'wazuh.setup.step3_title'
    | 'wazuh.setup.step3_desc'
    | 'wazuh.setup.connection_title'
    | 'wazuh.setup.indexer_skip'
    | 'wazuh.setup.indexer_skipped'
    | 'wazuh.setup.ca_explained'
    | 'wazuh.setup.ca_vs_skip'
    | 'wazuh.setup.skip_tls_warning'
    | 'wazuh.setup.required'
    | 'wazuh.setup.finish'
    | 'wazuh.field.api_url'
    | 'wazuh.field.api_url_hint'
    | 'wazuh.field.api_user'
    | 'wazuh.field.api_password'
    | 'wazuh.field.secret_saved'
    | 'wazuh.field.indexer_url'
    | 'wazuh.field.indexer_url_hint'
    | 'wazuh.field.indexer_user'
    | 'wazuh.field.indexer_password'
    | 'wazuh.field.ca_pem'
    | 'wazuh.field.ca_pem_hint'
    | 'wazuh.field.ca_pem_saved'
    | 'wazuh.field.skip_tls'
    | 'wazuh.field.agent_address'
    | 'wazuh.field.agent_address_hint'
    | 'wazuh.error.not_configured'
    | 'wazuh.error.unreachable'
    | 'wazuh.error.tls_untrusted'
    | 'wazuh.error.tls_wrong_host'
    | 'wazuh.error.bad_credentials'
    | 'wazuh.error.missing_permission'
    | 'wazuh.error.unsupported_version'
    | 'wazuh.error.address_not_in_certificate'
    | 'wazuh.error.rate_limited'
    | 'wazuh.error.invalid_response'
    | 'wazuh.error.invalid_api_url'
    | 'wazuh.error.invalid_indexer_url'
    | 'wazuh.error.invalid_api_user'
    | 'wazuh.error.invalid_indexer_user'
    | 'wazuh.error.invalid_indexer_credentials'
    | 'wazuh.error.invalid_agent_address'
    | 'wazuh.error.invalid_ca'
    | 'wazuh.error.invalid_settings'
    | 'wazuh.error.foreign_config'
    | 'wazuh.error.unknown_agent'
    | 'wazuh.error.invalid_id'
    | 'wazuh.error.invalid_input'
    | 'wazuh.error.no_findings'
    | 'wazuh.error.not_uniform'
    | 'wazuh.error.level_too_high'
    | 'wazuh.error.unknown_level'
    | 'wazuh.error.protected_source'
    | 'wazuh.error.unsupported_value'
    | 'wazuh.error.missing_folder'
    | 'wazuh.error.covers_important'
    | 'wazuh.error.limit_reached'
    | 'wazuh.error.name_mismatch'
    | 'wazuh.error.invalid_state_file'
    | 'wazuh.error.invalid_ignore_path'
    | 'wazuh.error.protected_path'
    | 'wazuh.error.too_many_ignore_paths'
    | 'wazuh.light.red'
    | 'wazuh.light.yellow'
    | 'wazuh.light.green'
    | 'wazuh.light.grey'
    | 'wazuh.sentence.never_connected'
    | 'wazuh.sentence.no_indexer_data'
    | 'wazuh.sentence.no_data'
    | 'wazuh.sentence.old_agent'
    | 'wazuh.sentence.critical_findings'
    | 'wazuh.sentence.critical_findings_one'
    | 'wazuh.sentence.critical_vulnerabilities'
    | 'wazuh.sentence.critical_vulnerabilities_one'
    | 'wazuh.sentence.high_findings'
    | 'wazuh.sentence.high_findings_one'
    | 'wazuh.sentence.high_vulnerabilities'
    | 'wazuh.sentence.high_vulnerabilities_one'
    | 'wazuh.sentence.disconnected'
    | 'wazuh.sentence.disconnected_one'
    | 'wazuh.sentence.not_active'
    | 'wazuh.sentence.green'
    | 'wazuh.status.active'
    | 'wazuh.status.disconnected'
    | 'wazuh.status.pending'
    | 'wazuh.status.never_connected'
    | 'wazuh.level.critical'
    | 'wazuh.level.high'
    | 'wazuh.level.medium'
    | 'wazuh.level.low'
    | 'wazuh.level.info'
    | 'wazuh.level.informational'
    | 'wazuh.overview.all_good'
    | 'wazuh.overview.summary'
    | 'wazuh.overview.counts'
    | 'wazuh.overview.manager'
    | 'wazuh.overview.indexer'
    | 'wazuh.overview.ok'
    | 'wazuh.overview.self_ok'
    | 'wazuh.overview.self_problems'
    | 'wazuh.overview.self_details'
    | 'wazuh.overview.indexer_off'
    | 'wazuh.overview.devices'
    | 'wazuh.overview.no_devices'
    | 'wazuh.overview.details'
    | 'wazuh.overview.hide_details'
    | 'wazuh.overview.loading_details'
    | 'wazuh.overview.technical'
    | 'wazuh.overview.rule'
    | 'wazuh.overview.cve'
    | 'wazuh.overview.original_title'
    | 'wazuh.overview.category'
    | 'wazuh.overview.technique'
    | 'wazuh.overview.what_to_do'
    | 'wazuh.overview.findings'
    | 'wazuh.overview.respond'
    | 'wazuh.overview.vulnerable_packages'
    | 'wazuh.overview.failed_checks'
    | 'wazuh.overview.no_findings'
    | 'wazuh.overview.no_vulnerabilities'
    | 'wazuh.overview.no_checks'
    | 'wazuh.overview.package'
    | 'wazuh.overview.version'
    | 'wazuh.overview.count'
    | 'wazuh.overview.level'
    | 'wazuh.overview.agent'
    | 'wazuh.overview.last_seen'
    | 'wazuh.overview.unknown_rule'
    | 'wazuh.overview.never'
    | 'wazuh.overview.disconnected_note'
    | 'wazuh.overview.block_note'
    | 'wazuh.overview.error_part'
    | 'wazuh.add.title'
    | 'wazuh.add.desc'
    | 'wazuh.add.platform'
    | 'wazuh.add.platform_windows'
    | 'wazuh.add.platform_debian'
    | 'wazuh.add.platform_fedora'
    | 'wazuh.add.platform_macos'
    | 'wazuh.add.name'
    | 'wazuh.add.name_hint'
    | 'wazuh.add.generate'
    | 'wazuh.add.generating'
    | 'wazuh.add.command_title'
    | 'wazuh.add.admin_shell'
    | 'wazuh.add.copy'
    | 'wazuh.add.copied'
    | 'wazuh.add.token_note'
    | 'wazuh.add.token_once'
    | 'wazuh.add.waiting'
    | 'wazuh.add.found'
    | 'wazuh.add.not_found'
    | 'wazuh.add.timeout'
    | 'wazuh.add.unsupported'
    | 'wazuh.add.version_unknown'
    | 'wazuh.add.error'
    | 'wazuh.features.title'
    | 'wazuh.features.desc'
    | 'wazuh.features.fileIntegrity'
    | 'wazuh.features.fileIntegrity_desc'
    | 'wazuh.features.watchDownloads'
    | 'wazuh.features.watchDownloads_desc'
    | 'wazuh.features.rootkit'
    | 'wazuh.features.rootkit_desc'
    | 'wazuh.features.configCheck'
    | 'wazuh.features.configCheck_desc'
    | 'wazuh.features.inventory'
    | 'wazuh.features.inventory_desc'
    | 'wazuh.features.docker'
    | 'wazuh.features.docker_desc'
    | 'wazuh.features.save'
    | 'wazuh.features.saved'
    | 'wazuh.features.foreign_title'
    | 'wazuh.features.foreign_text'
    | 'wazuh.features.read_only'
    | 'wazuh.features.never_written'
    | 'wazuh.features.ignore_title'
    | 'wazuh.features.ignore_hint'
    | 'wazuh.features.ignore_warning'
    | 'wazuh.features.top_folders'
    | 'wazuh.features.top_folders_loading'
    | 'wazuh.features.top_folders_empty'
    | 'wazuh.features.top_folders_load_failed'
    | 'wazuh.features.top_folders_add'
    | 'wazuh.features.top_folders_added'
    | 'wazuh.features.ignore_empty'
    | 'wazuh.features.ignore_placeholder'
    | 'wazuh.features.ignore_add'
    | 'wazuh.features.ignore_remove'
    | 'wazuh.connection.title'
    | 'wazuh.connection.desc'
    | 'wazuh.connection.saved'
    | 'wazuh.todos.title'
    | 'wazuh.todos.empty_ok'
    | 'wazuh.todos.empty_missing'
    | 'wazuh.todo.update_kernel'
    | 'wazuh.todo.update_kernel_how'
    | 'wazuh.todo.update_kernel_old'
    | 'wazuh.todo.update_kernel_newer'
    | 'wazuh.todo.update_kernel_other'
    | 'wazuh.todo.update_packages'
    | 'wazuh.todo.update_packages_one'
    | 'wazuh.todo.check_finding'
    | 'wazuh.todo.agent_offline'
    | 'wazuh.todo.agent_offline_one'
    | 'wazuh.todo.config_checks'
    | 'wazuh.todo.config_checks_how'
    | 'wazuh.todo.update_agent'
    | 'wazuh.todo.update_agent_how'
    | 'wazuh.todo.at_least'
    | 'wazuh.todo.view'
    | 'wazuh.vuln.title'
    | 'wazuh.vuln.unavailable'
    | 'wazuh.vuln.empty'
    | 'wazuh.vuln.empty_tasks'
    | 'wazuh.vuln.total'
    | 'wazuh.vuln.incomplete'
    | 'wazuh.vuln.unrated'
    | 'wazuh.vuln.on_device'
    | 'wazuh.vuln.and_more'
    | 'wazuh.vuln.fix_available'
    | 'wazuh.vuln.fix_available_no_version'
    | 'wazuh.vuln.no_fix'
    | 'wazuh.vuln.fix_unknown'
    | 'wazuh.vuln.needs_pro'
    | 'wazuh.vuln.score'
    | 'wazuh.vuln.running_kernel'
    | 'wazuh.vuln.unused_kernels'
    | 'wazuh.vuln.kernel_remove'
    | 'wazuh.vuln.kernel_update'
    | 'wazuh.vuln.kernel_reboot'
    | 'wazuh.vuln.step_remove_old'
    | 'wazuh.vuln.step_reboot_newer'
    | 'wazuh.vuln.step_other_flavour'
    | 'wazuh.vuln.step_unknown_running'
    | 'wazuh.vuln.step_restart_after_update'
    | 'wazuh.vuln.hint_zypper'
    | 'wazuh.vuln.under_evaluation'
    | 'wazuh.vuln.accept_risk'
    | 'wazuh.vuln.accept_title'
    | 'wazuh.vuln.accept_confirm'
    | 'wazuh.vuln.accept_intro'
    | 'wazuh.vuln.accept_consequence'
    | 'wazuh.vuln.accept_new_cve'
    | 'wazuh.vuln.accept_reason'
    | 'wazuh.vuln.accept_days'
    | 'wazuh.vuln.days_30'
    | 'wazuh.vuln.days_90'
    | 'wazuh.vuln.days_180'
    | 'wazuh.vuln.accept_saved'
    | 'wazuh.vuln.accept_failed'
    | 'wazuh.vuln.accept_remove'
    | 'wazuh.vuln.accept_remove_title'
    | 'wazuh.vuln.accept_remove_confirm'
    | 'wazuh.vuln.accept_remove_intro'
    | 'wazuh.vuln.accept_removed'
    | 'wazuh.vuln.accepted_title'
    | 'wazuh.vuln.accepted_until'
    | 'wazuh.vuln.critical_accepted_title'
    | 'wazuh.vuln.completed_title'
    | 'wazuh.vuln.completed_on'
    | 'wazuh.vuln.copy'
    | 'wazuh.vuln.copy_failed'
    | 'wazuh.vuln.no_command'
    | 'wazuh.vuln.previous'
    | 'wazuh.vuln.next'
    | 'wazuh.vuln.page'
    | 'wazuh.groups.title'
    | 'wazuh.groups.empty'
    | 'wazuh.groups.show_all'
    | 'wazuh.groups.show_less'
    | 'wazuh.groups.count'
    | 'wazuh.groups.truncated'
    | 'wazuh.groups.is_normal'
    | 'wazuh.groups.more_actions'
    | 'wazuh.groups.stop_recording'
    | 'wazuh.groups.stop_monitoring_folder'
    | 'wazuh.groups.folder'
    | 'wazuh.groups.first_seen'
    | 'wazuh.groups.examples'
    | 'wazuh.groups.device'
    | 'wazuh.context.loading'
    | 'wazuh.context.unavailable'
    | 'wazuh.context.what_happened'
    | 'wazuh.context.assessment'
    | 'wazuh.context.assessment_harmless'
    | 'wazuh.context.assessment_review'
    | 'wazuh.context.assessment_unclear'
    | 'wazuh.context.assessment_docker_reason'
    | 'wazuh.context.assessment_sniffer_reason'
    | 'wazuh.context.assessment_physical_reason'
    | 'wazuh.context.assessment_unknown_reason'
    | 'wazuh.context.assessment_vulnerability_reason'
    | 'wazuh.context.assessment_note'
    | 'wazuh.context.program'
    | 'wazuh.context.program_from_system'
    | 'wazuh.context.process_number'
    | 'wazuh.context.started_by'
    | 'wazuh.context.started_by_number'
    | 'wazuh.context.user'
    | 'wazuh.context.interface'
    | 'wazuh.context.file'
    | 'wazuh.context.address'
    | 'wazuh.context.outcome'
    | 'wazuh.context.action'
    | 'wazuh.context.wazuh_says'
    | 'wazuh.context.no_details'
    | 'wazuh.context.how_often'
    | 'wazuh.context.first_seen'
    | 'wazuh.context.last_seen'
    | 'wazuh.context.chart_title'
    | 'wazuh.context.other_devices'
    | 'wazuh.context.other_devices_none'
    | 'wazuh.context.hidden_noise'
    | 'wazuh.context.hidden_noise_capped'
    | 'wazuh.context.hidden_noise_one'
    | 'wazuh.context.single_messages'
    | 'wazuh.context.load_more'
    | 'wazuh.context.no_more'
    | 'wazuh.context.surrounding'
    | 'wazuh.context.surrounding_none'
    | 'wazuh.context.logins'
    | 'wazuh.context.logins_none'
    | 'wazuh.context.open_search'
    | 'wazuh.context.open_device'
    | 'wazuh.context.detail_loading'
    | 'wazuh.context.detail_unavailable'
    | 'wazuh.context.no_single'
    | 'wazuh.context.no_other'
    | 'wazuh.context.outcome_success'
    | 'wazuh.context.outcome_failure'
    | 'wazuh.context.local'
    | 'wazuh.mute.title'
    | 'wazuh.mute.intro'
    | 'wazuh.mute.scope_folder'
    | 'wazuh.mute.scope_below'
    | 'wazuh.mute.scope_rule'
    | 'wazuh.mute.critical_note'
    | 'wazuh.mute.undo_note'
    | 'wazuh.mute.confirm'
    | 'wazuh.mute.saved'
    | 'wazuh.mute.failed'
    | 'wazuh.noise.title'
    | 'wazuh.noise.intro'
    | 'wazuh.noise.docker_firewall'
    | 'wazuh.noise.docker_network'
    | 'wazuh.noise.docker_files'
    | 'wazuh.noise.database_files'
    | 'wazuh.noise.efi_rootcheck'
    | 'wazuh.noise.file_tip'
    | 'wazuh.noise.count'
    | 'wazuh.exception.title'
    | 'wazuh.exception.intro'
    | 'wazuh.exception.count_24h'
    | 'wazuh.exception.other_rules'
    | 'wazuh.exception.other_rules_none'
    | 'wazuh.exception.other_rule'
    | 'wazuh.exception.only_program'
    | 'wazuh.exception.only_user'
    | 'wazuh.exception.warning'
    | 'wazuh.exception.covers_important'
    | 'wazuh.exception.confirm'
    | 'wazuh.exception.saved'
    | 'wazuh.exception.failed'
    | 'wazuh.exception.loading'
    | 'wazuh.ignore_folder.title'
    | 'wazuh.ignore_folder.intro'
    | 'wazuh.ignore_folder.warning'
    | 'wazuh.ignore_folder.confirm'
    | 'wazuh.ignore_folder.saved'
    | 'wazuh.ignore_folder.failed'
    | 'wazuh.exceptions.title'
    | 'wazuh.exceptions.record_again'
    | 'wazuh.exceptions.removed'
    | 'wazuh.exceptions.failed'
    | 'wazuh.exceptions.since'
    | 'wazuh.mutes.title'
    | 'wazuh.mutes.since'
    | 'wazuh.mutes.show_again'
    | 'wazuh.mutes.removed'
    | 'wazuh.mutes.failed'
    | 'wazuh.mutes.whole_rule'
    | 'wazuh.overview.more_checks'
    | 'wazuh.technique.T1110.title'
    | 'wazuh.technique.T1110.action'
    | 'wazuh.technique.T1078.title'
    | 'wazuh.technique.T1078.action'
    | 'wazuh.technique.T1059.title'
    | 'wazuh.technique.T1059.action'
    | 'wazuh.technique.T1053.title'
    | 'wazuh.technique.T1053.action'
    | 'wazuh.technique.T1543.title'
    | 'wazuh.technique.T1543.action'
    | 'wazuh.technique.T1136.title'
    | 'wazuh.technique.T1136.action'
    | 'wazuh.technique.T1098.title'
    | 'wazuh.technique.T1098.action'
    | 'wazuh.technique.T1548.title'
    | 'wazuh.technique.T1548.action'
    | 'wazuh.technique.T1562.title'
    | 'wazuh.technique.T1562.action'
    | 'wazuh.technique.T1070.title'
    | 'wazuh.technique.T1070.action'
    | 'wazuh.technique.T1486.title'
    | 'wazuh.technique.T1486.action'
    | 'wazuh.technique.T1190.title'
    | 'wazuh.technique.T1190.action'
    | 'wazuh.technique.T1105.title'
    | 'wazuh.technique.T1105.action'
    | 'wazuh.technique.T1021.title'
    | 'wazuh.technique.T1021.action'
    | 'wazuh.technique.T1204.title'
    | 'wazuh.technique.T1204.action'
    | 'wazuh.technique.T1566.title'
    | 'wazuh.technique.T1566.action'
    | 'wazuh.technique.T1686.title'
    | 'wazuh.technique.T1686.action'
    | 'wazuh.technique.T1565.title'
    | 'wazuh.technique.T1565.action'
    | 'wazuh.technique.T1036.title'
    | 'wazuh.technique.T1036.action'
    | 'wazuh.technique.T1485.title'
    | 'wazuh.technique.T1485.action'
    | 'wazuh.technique.T1040.title'
    | 'wazuh.technique.T1040.action'
    | 'wazuh.technique.T1222.title'
    | 'wazuh.technique.T1222.action'
    | 'wazuh.technique.T1014.title'
    | 'wazuh.technique.T1014.action'
    | 'wazuh.generic.critical.title'
    | 'wazuh.generic.critical.action'
    | 'wazuh.generic.high.title'
    | 'wazuh.generic.high.action'
    | 'wazuh.generic.medium.title'
    | 'wazuh.generic.medium.action'
    | 'wazuh.generic.low.title'
    | 'wazuh.generic.low.action'
    | 'wazuh.generic.info.title'
    | 'wazuh.generic.info.action'
    | 'wazuh.generic.informational.title'
    | 'wazuh.generic.informational.action'
    | 'wazuh.vulnerability_finding.title'
    | 'wazuh.vulnerability_finding.action'
    | 'wazuh.device.tab_overview'
    | 'wazuh.device.tab_ports'
    | 'wazuh.device.tab_logins'
    | 'wazuh.device.tab_users'
    | 'wazuh.device.tab_software'
    | 'wazuh.device.tab_security'
    | 'nav.wazuh_search'
    | 'wazuh.search.link'
    | 'wazuh.search.title'
    | 'wazuh.search.subtitle'
    | 'wazuh.search.desc'
    | 'wazuh.search.agent'
    | 'wazuh.search.agent_all'
    | 'wazuh.search.range'
    | 'wazuh.search.range_1h'
    | 'wazuh.search.range_24h'
    | 'wazuh.search.range_7d'
    | 'wazuh.search.range_30d'
    | 'wazuh.search.range_custom'
    | 'wazuh.search.from'
    | 'wazuh.search.to'
    | 'wazuh.search.range_hint'
    | 'wazuh.search.level'
    | 'wazuh.search.level_all'
    | 'wazuh.search.integration'
    | 'wazuh.search.rule_title'
    | 'wazuh.search.user'
    | 'wazuh.search.user_hint'
    | 'wazuh.search.ip'
    | 'wazuh.search.ip_source'
    | 'wazuh.search.ip_destination'
    | 'wazuh.search.ip_hint'
    | 'wazuh.search.file_path'
    | 'wazuh.search.process'
    | 'wazuh.search.text'
    | 'wazuh.search.text_hint'
    | 'wazuh.search.apply'
    | 'wazuh.search.reset'
    | 'wazuh.search.export'
    | 'wazuh.search.export_note'
    | 'wazuh.search.results'
    | 'wazuh.search.over_total'
    | 'wazuh.search.empty'
    | 'wazuh.search.load_failed'
    | 'wazuh.search.invalid'
    | 'wazuh.search.prev'
    | 'wazuh.search.next'
    | 'wazuh.search.chart_title'
    | 'wazuh.search.chart_unavailable'
    | 'wazuh.search.detail'
    | 'wazuh.search.detail_original'
    | 'wazuh.search.detail_fields'
    | 'wazuh.search.detail_wazuh_says'
    | 'wazuh.search.text_too_short'
    | 'wazuh.search.text_range_too_large'
    | 'wazuh.search.detail_no_fields'
    | 'wazuh.search.close'
    | 'wazuh.search.back'
    | 'wazuh.search.to_wazuh'
    | 'wazuh.search.detail_load_failed'
    | 'wazuh.search.more_filters'
    | 'wazuh.search.fewer_filters'
    | 'wazuh.search.not_found'
    | 'wazuh.device.tab_processes'
    | 'wazuh.device.tab_network'
    | 'wazuh.device.tab_extensions'
    | 'wazuh.device.tab_files'
    | 'wazuh.device.tab_hotfixes'
    | 'wazuh.device.processes_empty'
    | 'wazuh.device.processes_masked'
    | 'wazuh.device.processes_col_name'
    | 'wazuh.device.processes_col_pid'
    | 'wazuh.device.processes_col_parent'
    | 'wazuh.device.processes_col_command'
    | 'wazuh.device.processes_col_start'
    | 'wazuh.device.network_empty'
    | 'wazuh.device.network_docker'
    | 'wazuh.device.network_col_name'
    | 'wazuh.device.network_col_state'
    | 'wazuh.device.network_col_type'
    | 'wazuh.device.network_col_mtu'
    | 'wazuh.device.network_col_mac'
    | 'wazuh.device.network_col_ip'
    | 'wazuh.device.network_col_netmask'
    | 'wazuh.device.network_col_ingress'
    | 'wazuh.device.network_col_egress'
    | 'wazuh.device.network_col_errors'
    | 'wazuh.device.network_col_drops'
    | 'wazuh.device.extensions_empty'
    | 'wazuh.device.extensions_not_store'
    | 'wazuh.device.extensions_enabled'
    | 'wazuh.device.extensions_disabled'
    | 'wazuh.device.extensions_permissions'
    | 'wazuh.device.extensions_col_browser'
    | 'wazuh.device.extensions_col_name'
    | 'wazuh.device.extensions_col_version'
    | 'wazuh.device.hotfixes_empty'
    | 'wazuh.device.hotfixes_windows_only'
    | 'wazuh.device.files_empty'
    | 'wazuh.device.files_prefix'
    | 'wazuh.device.files_prefix_hint'
    | 'wazuh.device.files_col_path'
    | 'wazuh.device.files_col_size'
    | 'wazuh.device.files_col_owner'
    | 'wazuh.device.files_col_permissions'
    | 'wazuh.device.files_col_mtime'
    | 'wazuh.device.files_col_hash'
    | 'wazuh.device.files_history'
    | 'wazuh.device.files_history_empty'
    | 'wazuh.device.files_history_unknown_actor'
    | 'wazuh.device.files_history_show'
    | 'wazuh.device.files_history_action'
    | 'wazuh.device.files_history_reason'
    | 'wazuh.device.files_history_user'
    | 'wazuh.device.files_history_process'
    | 'wazuh.device.prev'
    | 'wazuh.device.next'
    | 'wazuh.device.page'
    | 'wazuh.device.list_empty'
    | 'wazuh.device.search_placeholder_extra'
    | 'wazuh.device.learning'
    | 'wazuh.device.no_inventory'
    | 'wazuh.device.no_inventory_old'
    | 'wazuh.device.section_error'
    | 'wazuh.device.hostname'
    | 'wazuh.device.os'
    | 'wazuh.device.kernel'
    | 'wazuh.device.architecture'
    | 'wazuh.device.memory'
    | 'wazuh.device.memory_of'
    | 'wazuh.device.cpu'
    | 'wazuh.device.cores'
    | 'wazuh.device.recent_changes'
    | 'wazuh.device.no_changes'
    | 'wazuh.device.ports_network'
    | 'wazuh.device.ports_local'
    | 'wazuh.device.ports_dynamic'
    | 'wazuh.device.ports_dynamic_note'
    | 'wazuh.device.ports_db_note'
    | 'wazuh.device.ports_empty'
    | 'wazuh.device.port.514'
    | 'wazuh.device.port.5433'
    | 'wazuh.device.port.9001'
    | 'wazuh.device.logins_empty'
    | 'wazuh.device.logins_local'
    | 'wazuh.device.logins_success'
    | 'wazuh.device.logins_failure'
    | 'wazuh.device.logins_from'
    | 'wazuh.device.logins_count'
    | 'wazuh.device.logins_last'
    | 'wazuh.device.users_empty'
    | 'wazuh.device.users_admin'
    | 'wazuh.device.users_hidden'
    | 'wazuh.device.users_system'
    | 'wazuh.device.users_system_count'
    | 'wazuh.device.users_shell'
    | 'wazuh.device.users_id'
    | 'wazuh.device.users_last_login'
    | 'wazuh.device.software_title'
    | 'wazuh.device.services_title'
    | 'wazuh.device.search_placeholder'
    | 'wazuh.device.search_empty'
    | 'wazuh.device.search_loading'
    | 'wazuh.device.service_running'
    | 'wazuh.device.service_stopped'
    | 'wazuh.device.service_failed'
    | 'wazuh.device.service_other'
    | 'wazuh.device.service_enabled'
    | 'wazuh.device.service_disabled'
    | 'wazuh.device.summary_running'
    | 'wazuh.device.summary_failed'
    | 'wazuh.device.summary_enabled'
    | 'wazuh.device.software_count'
    | 'wazuh.device.software_count_one'
    | 'wazuh.device.software_recent'
    | 'wazuh.device.change.port_opened'
    | 'wazuh.device.change.port_closed'
    | 'wazuh.device.change.user_added'
    | 'wazuh.device.change.user_removed'
    | 'wazuh.device.change.user_became_admin'
    | 'wazuh.device.change.software_added'
    | 'wazuh.device.change.software_removed'
    | 'wazuh.device.change.software_updated'
    | 'wazuh.device.change.service_added'
    | 'wazuh.device.change.service_failed'
    | 'wazuh.todo.update_kernel_detail'
    | 'devices.col_wazuh'
    | 'devices.private_mac'
    | 'devices.wazuh_display_only'
    | 'nav.patchmon'
    | 'security.audit.action.patchmon.config'
    | 'security.audit.action.patchmon.update'
    | 'wazuh.field.dashboard_url'
    | 'wazuh.field.dashboard_url_hint'
    | 'wazuh.error.invalid_dashboard_url'
    | 'advanced.patchmon'
    | 'advanced.wazuh_link'
    | 'advanced.not_set_up'
    | 'patchmon.title'
    | 'patchmon.subtitle'
    | 'patchmon.tab_hosts'
    | 'patchmon.tab_connection'
    | 'patchmon.refresh'
    | 'patchmon.open_in_patchmon'
    | 'patchmon.not_configured_title'
    | 'patchmon.not_configured_desc'
    | 'patchmon.setup_hint'
    | 'patchmon.load_failed'
    | 'patchmon.save_failed'
    | 'patchmon.saved'
    | 'patchmon.test'
    | 'patchmon.testing'
    | 'patchmon.saving'
    | 'patchmon.save'
    | 'patchmon.test_ok'
    | 'patchmon.test_failed'
    | 'patchmon.summary.hosts'
    | 'patchmon.summary.hosts_security'
    | 'patchmon.summary.open_security'
    | 'patchmon.summary.reboot_needed'
    | 'patchmon.host.last_report'
    | 'patchmon.host.stale'
    | 'patchmon.host.never'
    | 'patchmon.host.reboot_badge'
    | 'patchmon.host.security_updates'
    | 'patchmon.host.updates'
    | 'patchmon.host.packages'
    | 'patchmon.host.load_packages_failed'
    | 'patchmon.packages.col_package'
    | 'patchmon.packages.col_installed'
    | 'patchmon.packages.col_available'
    | 'patchmon.packages.col_security'
    | 'patchmon.packages.security_badge'
    | 'patchmon.packages.none'
    | 'patchmon.packages.no_updates'
    | 'patchmon.action.install_security'
    | 'patchmon.action.install_all'
    | 'patchmon.action.update_not_configured'
    | 'patchmon.action.starting'
    | 'patchmon.action.run_active'
    | 'patchmon.confirm.title_security'
    | 'patchmon.confirm.title_all'
    | 'patchmon.confirm.host'
    | 'patchmon.confirm.count'
    | 'patchmon.confirm.package_list'
    | 'patchmon.confirm.note_services'
    | 'patchmon.confirm.note_dependencies'
    | 'patchmon.confirm.note_no_rollback'
    | 'patchmon.confirm.note_no_reboot'
    | 'patchmon.confirm.note_dns'
    | 'patchmon.confirm.start'
    | 'patchmon.run.status.queued'
    | 'patchmon.run.status.scheduled'
    | 'patchmon.run.status.running'
    | 'patchmon.run.status.agent_disconnected'
    | 'patchmon.run.status.pending_validation'
    | 'patchmon.run.status.pending_approval'
    | 'patchmon.run.status.validated'
    | 'patchmon.run.status.approved'
    | 'patchmon.run.status.completed'
    | 'patchmon.run.status.failed'
    | 'patchmon.run.status.cancelled'
    | 'patchmon.run.status.timed_out'
    | 'patchmon.run.status.unknown'
    | 'patchmon.run.reboot_required'
    | 'patchmon.run.output'
    | 'patchmon.run.no_output'
    | 'patchmon.run.error'
    | 'patchmon.run.unknown_result'
    | 'patchmon.run.start_failed'
    | 'patchmon.connection.desc'
    | 'patchmon.connection.api_key_desc'
    | 'patchmon.connection.user_desc'
    | 'patchmon.connection.user_role'
    | 'patchmon.connection.no_2fa'
    | 'patchmon.connection.read_label'
    | 'patchmon.connection.login_label'
    | 'patchmon.field.url'
    | 'patchmon.field.url_hint'
    | 'patchmon.field.api_key'
    | 'patchmon.field.api_key_hint'
    | 'patchmon.field.api_secret'
    | 'patchmon.field.username'
    | 'patchmon.field.username_hint'
    | 'patchmon.field.password'
    | 'patchmon.field.ca_pem'
    | 'patchmon.field.ca_pem_hint'
    | 'patchmon.field.ca_pem_saved'
    | 'patchmon.field.skip_tls'
    | 'patchmon.field.secret_saved'
    | 'patchmon.error.not_configured'
    | 'patchmon.error.update_not_configured'
    | 'patchmon.error.unauthorized'
    | 'patchmon.error.forbidden'
    | 'patchmon.error.tfa_required'
    | 'patchmon.error.login_failed'
    | 'patchmon.error.locked'
    | 'patchmon.error.run_active'
    | 'patchmon.error.not_found'
    | 'patchmon.error.unsupported'
    | 'patchmon.error.unreachable'
    | 'patchmon.error.timeout'
    | 'patchmon.error.tls_error'
    | 'patchmon.error.invalid_response'
    | 'patchmon.error.invalid_url'
    | 'patchmon.error.invalid_api_key'
    | 'patchmon.error.invalid_username'
    | 'patchmon.error.invalid_ca'
    | 'patchmon.error.invalid_id'
    | 'patchmon.error.invalid_input'
    | 'patchmon.error.packages_changed'
    | 'patchmon.error.nothing_to_update'
    | 'patchmon.error.invalid_package'
    | 'patchmon.error.too_many_packages'
    | 'patchmon.error.unknown_result'
    | 'patchmon.reboot.title'
    | 'patchmon.reboot.reason_flag'
    | 'patchmon.reboot.reason_kernel'
    | 'patchmon.reboot.on_device'
    | 'patchmon.reboot.open_host'
    | 'patchmon.reboot.terminal_hint'
    | 'patchmon.details.title'
    | 'patchmon.details.architecture'
    | 'patchmon.details.running_kernel'
    | 'patchmon.details.installed_kernel'
    | 'patchmon.details.uptime'
    | 'patchmon.details.last_boot'
    | 'patchmon.details.cpu'
    | 'patchmon.details.core_one'
    | 'patchmon.details.cores'
    | 'patchmon.details.ram'
    | 'patchmon.details.ram_value'
    | 'patchmon.details.disks'
    | 'patchmon.details.used'
    | 'patchmon.details.no_data'
    | 'patchmon.history.title'
    | 'patchmon.history.none'
    | 'patchmon.history.not_configured'
    | 'patchmon.history.type_all'
    | 'patchmon.history.type_package'
    | 'patchmon.history.type_unknown'
    | 'patchmon.history.scheduled_for'
    | 'patchmon.history.triggered_by'
    | 'patchmon.history.packages'
    | 'patchmon.history.packages_one'
    | 'patchmon.history.duration_label'
    | 'patchmon.history.duration_seconds'
    | 'patchmon.history.duration_minutes';

export const translations: Record<Language, Record<string, string>> = {
    en: {
        'app.title': 'UnifiedDNS',
        'overview.title': 'Overview',
        'nav.overview': 'Overview',
        'nav.group_overview': 'Overview',
        'nav.group_security': 'Security',
        'nav.group_dns': 'DNS',
        'nav.group_network': 'Network & Analysis',
        'nav.group_system': 'System',
        'nav.live_stream': 'Live Stream',
        'nav.cache': 'Cache Analytics',
        'nav.topology': 'Topology',
        'nav.cloudflare': 'Cloudflare',
        'nav.search': 'Quick search',
        'nav.search_title': 'Quick search',
        'nav.search_no_results': 'No pages found',
        'nav.open_menu': 'Open menu',
        'nav.close_menu': 'Close menu',
        'nav.search_placeholder': 'Search pages...',
        'nav.main_menu': 'Main menu',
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
        'settings.opnsense_title': 'OPNsense DHCP Discovery',
        'settings.opnsense_hint': 'Reads leases and the ARP table directly from OPNsense. The credentials stay on the server.',
        'settings.opnsense_url': 'OPNsense URL',
        'settings.opnsense_url_placeholder': 'https://192.168.1.1',
        'settings.opnsense_backend': 'DHCP Backend',
        'settings.opnsense_backend_kea': 'Kea DHCP (modern)',
        'settings.opnsense_backend_dnsmasq': 'Dnsmasq (legacy/small)',
        'settings.opnsense_skip_ssl': 'Skip SSL verification (self-signed certificates)',
        'settings.opnsense_api_key': 'API Key',
        'settings.opnsense_api_secret': 'API Secret',
        'settings.opnsense_secret_saved': 'saved',
        'settings.opnsense_alias': 'Block alias',
        'settings.opnsense_alias_placeholder': 'e.g. DASHBOARD_BLOCKED',
        'settings.opnsense_alias_hint': 'Optional: name of an OPNsense alias that device blocks may add addresses to. The dashboard never creates the alias or a firewall rule - create both by hand first. Leave empty to switch internet blocks off.',
        'settings.opnsense_attacker_alias': 'Attacker alias',
        'settings.opnsense_attacker_alias_placeholder': 'e.g. DASHBOARD_ATTACKER',
        'settings.opnsense_attacker_alias_hint': 'Optional: name of an OPNsense alias for remote (attacker) addresses from IDS incidents. It must differ from the block alias. The dashboard never creates the alias or a firewall rule - create both by hand first. Leave empty to switch remote blocks off.',
        'settings.opnsense_test': 'Test Connection',
        'settings.opnsense_testing': 'Testing...',
        'settings.opnsense_test_success': 'Success! Found {0} leases.',
        'settings.opnsense_test_failed': 'Test failed: {0}',
        'settings.opnsense_save': 'Save OPNsense Config',
        'settings.opnsense_saving': 'Saving...',
        'settings.opnsense_saved': 'OPNsense configuration saved to the server.',
        'settings.opnsense_save_failed': 'The OPNsense configuration could not be saved.',
        'settings.opnsense_loading': 'Loading OPNsense settings...',
        'settings.opnsense_load_failed': 'The OPNsense settings could not be loaded.',
        'settings.opnsense_note': 'Credentials are stored on the server (/app/config_mount/opnsense.json) and never sent to the browser.',
        'settings.opnsense_error.invalid_url': 'The URL must be a valid http(s) URL without credentials.',
        'settings.opnsense_error.invalid_backend': 'Choose Kea or Dnsmasq as the DHCP backend.',
        'settings.opnsense_error.invalid_alias': 'The alias must start with a letter and may only contain letters, digits and _ (max. 32 characters).',
        'settings.opnsense_error.alias_conflict': 'The attacker alias must differ from the block alias.',
        'settings.opnsense_error.opnsense_not_configured': 'OPNsense is not configured yet, or the stored credentials do not belong to this URL.',
        'settings.opnsense_error.opnsense_unreachable': 'OPNsense could not be reached or rejected the request.',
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
        'dashboard.status_card_title': 'Is everything OK?',
        'dashboard.status_all_ok': 'Everything looks good.',
        'dashboard.status_problems': '{0} things need attention',
        'dashboard.status_problems_one': '1 thing needs attention',
        'dashboard.status_unknown': 'Some sources could not be checked.',
        'dashboard.status_unknown_one': 'One source could not be checked.',
        'dashboard.status_details': 'Details',
        'dashboard.status_problem_label': 'Problem',
        'dashboard.status_unknown_label': 'Not checkable',
        'dashboard.status_adguard': 'AdGuard could not be checked',
        'dashboard.status_adguard_down': 'AdGuard is not responding',
        'dashboard.status_technitium_down': 'Technitium is not responding',
        'dashboard.status_no_urgent': 'No urgent problems.',
        'dashboard.status_ok_label': 'OK',
        'dashboard.status_all_good': 'All good',
        'dashboard.status_notice_label': 'Notice',
        'dashboard.status_open_medium_incidents': '{0} open medium-severity incidents',
        'dashboard.status_open_medium_incidents_one': '1 open medium-severity incident',
        'dashboard.status_wazuh_devices': '{0} devices need your help (Wazuh)',
        'dashboard.status_wazuh_devices_one': '1 device needs your help (Wazuh)',
        'dashboard.status_protection_off': 'Protection is off',
        'dashboard.status_technitium': 'Technitium could not be checked',
        'dashboard.status_open_incidents': '{0} open high-severity incidents',
        'dashboard.status_open_incidents_one': '1 open high-severity incident',
        'dashboard.status_new_devices': '{0} new devices',
        'dashboard.status_new_devices_one': '1 new device',
        'dashboard.status_wazuh': 'Wazuh could not be checked',
        'dashboard.status_wazuh_down': 'Wazuh is not reachable',
        'dashboard.chart_summary': 'DNS traffic: {0} queries over {1} hours, peak {2} queries.',
        'dashboard.not_checkable': 'Not checkable',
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
        'zones.technitium_error': 'Technitium zones could not be loaded.',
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
        'login.locked': 'Too many failed attempts. Please wait a few minutes and try again.',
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
        'cloudflare.time_days_ago_one': '1 day ago',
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
        'notifications.weekly_report.title': 'Weekly report',
        'notifications.weekly_report.desc': 'A short summary once a week, sent through the channels above. Off by default.',
        'notifications.weekly_report.enabled': 'Send the weekly report',
        'notifications.weekly_report.enabled_desc': 'Only when notifications are on and a channel is enabled.',
        'notifications.weekly_report.weekday': 'Weekday',
        'notifications.weekly_report.weekday_0': 'Sunday',
        'notifications.weekly_report.weekday_1': 'Monday',
        'notifications.weekly_report.weekday_2': 'Tuesday',
        'notifications.weekly_report.weekday_3': 'Wednesday',
        'notifications.weekly_report.weekday_4': 'Thursday',
        'notifications.weekly_report.weekday_5': 'Friday',
        'notifications.weekly_report.weekday_6': 'Saturday',
        'notifications.weekly_report.hour': 'Hour',
        'notifications.weekly_report.hour_desc': 'Hour of the day, 0-23, in Europe/Berlin time.',
        'notifications.weekly_report.timezone': 'Time zone: Europe/Berlin.',
        'notifications.weekly_report.save': 'Save weekly report',
        'notifications.weekly_report.saving': 'Saving…',
        'notifications.weekly_report.saved': 'Weekly report settings saved.',
        'notifications.weekly_report.save_failed': 'The weekly report settings could not be saved.',
        'notifications.weekly_report.preview': 'Preview',
        'notifications.weekly_report.previewing': 'Loading preview…',
        'notifications.weekly_report.preview_failed': 'The preview could not be loaded.',
        'notifications.weekly_report.send_now': 'Send now',
        'notifications.weekly_report.sending': 'Sending…',
        'notifications.weekly_report.sent': 'Weekly report sent.',
        'notifications.weekly_report.send_failed': 'The weekly report could not be sent.',
        'notifications.weekly_report.last_sent': 'Last sent for week {0}.',
        'notifications.weekly_report.never_sent': 'Not sent yet.',
        'notifications.weekly_report.no_channels': 'No channel is active, so nothing can be sent.',
        'notifications.error.invalid_ntfy_url': 'The ntfy server URL must be a valid http(s) URL without credentials.',
        'notifications.error.invalid_ntfy_topic': 'The ntfy topic may only contain letters, digits, - and _ (1-64 characters).',
        'notifications.error.invalid_telegram_token': 'The bot token is not valid. It has the form 123456789:AA…',
        'notifications.error.invalid_telegram_chat': 'The chat ID must be a number or @channelname.',
        'notifications.error.invalid_webhook_url': 'The webhook URL must be a valid http(s) URL without credentials.',
        'notifications.error.invalid_hours': 'The pause time must be between 1 and 72 hours.',
        'notifications.error.no_channel': 'Enable at least one channel before turning notifications on.',
        'notifications.event_security_incident': 'Security incidents',
        'notifications.event_security_incident_desc': 'Malware, DNS bypass, tunnels and other findings of the security monitor.',
        'nav.security': 'Security',
        'nav.devices': 'Devices',
        'nav.exposure': 'Exposure check',
        'nav.sensors': 'Honeypots & logs',
        'exposure.port.21': 'FTP (file transfer)',
        'exposure.port.22': 'SSH (remote admin)',
        'exposure.port.23': 'Telnet (unencrypted remote admin)',
        'exposure.port.25': 'SMTP (email sending)',
        'exposure.port.53': 'DNS (name resolution)',
        'exposure.port.80': 'HTTP (unencrypted website)',
        'exposure.port.81': 'HTTP (web server or proxy)',
        'exposure.port.110': 'POP3 (email)',
        'exposure.port.111': 'RPC (network service)',
        'exposure.port.135': 'Windows RPC',
        'exposure.port.139': 'Windows file sharing (legacy)',
        'exposure.port.143': 'IMAP (email)',
        'exposure.port.389': 'LDAP (directory service)',
        'exposure.port.443': 'HTTPS (website)',
        'exposure.port.445': 'Windows file sharing (SMB)',
        'exposure.port.515': 'LPD (printing)',
        'exposure.port.548': 'AFP (Apple file sharing)',
        'exposure.port.554': 'RTSP (camera stream)',
        'exposure.port.587': 'SMTP (email with login)',
        'exposure.port.631': 'IPP (printing)',
        'exposure.port.993': 'IMAP over TLS (email)',
        'exposure.port.995': 'POP3 over TLS (email)',
        'exposure.port.1433': 'Microsoft SQL Server',
        'exposure.port.1521': 'Oracle database',
        'exposure.port.1723': 'PPTP (old VPN)',
        'exposure.port.1883': 'MQTT (device communication)',
        'exposure.port.2049': 'NFS (file sharing)',
        'exposure.port.2375': 'Docker (unencrypted)',
        'exposure.port.2376': 'Docker (encrypted)',
        'exposure.port.3000': 'Development server',
        'exposure.port.3306': 'MySQL database',
        'exposure.port.3389': 'Remote Desktop (Windows)',
        'exposure.port.5000': 'Development server',
        'exposure.port.5432': 'PostgreSQL database',
        'exposure.port.5555': 'Android debugging',
        'exposure.port.5900': 'VNC (screen sharing)',
        'exposure.port.5985': 'Windows remote management (HTTP)',
        'exposure.port.6379': 'Redis database',
        'exposure.port.8000': 'Development server',
        'exposure.port.8006': 'Proxmox web interface',
        'exposure.port.8080': 'HTTP (proxy or website)',
        'exposure.port.8123': 'Home Assistant',
        'exposure.port.8443': 'HTTPS (alternative website)',
        'exposure.port.8883': 'MQTT over TLS',
        'exposure.port.9000': 'Admin interface',
        'exposure.port.9090': 'Prometheus (monitoring)',
        'exposure.port.9100': 'Printing (raw)',
        'exposure.port.9200': 'Elasticsearch',
        'exposure.port.10000': 'Webmin (admin)',
        'exposure.port.11211': 'Memcached',
        'exposure.port.27017': 'MongoDB',
        'exposure.port.32400': 'Plex (media server)',
        'security.title': 'Security',
        'security.subtitle': 'Monitor for attacks and unusual DNS traffic.',
        'security.load_failed': 'The security monitor could not be loaded.',
        'security.tab_incidents': 'Incidents',
        'security.tab_new_domains': 'New domains',
        'security.tab_blocks': 'Blocks',
        'security.tab_automation': 'Automation',
        'security.tab_port_scans': 'Port scans',
        'security.audit.action.portScan.config': 'Port scan settings',
        'security.port_scans.dry_run_banner':
            'Trial run only: this tab only records which addresses would be blocked. Nothing is ever blocked, and no incidents or notifications are created.',
        'security.port_scans.monitor_off':
            'The security monitor is off, so no new firewall log data is collected.',
        'security.port_scans.source_unconfigured':
            'OPNsense is not connected, or the "opnsenseFirewall" detector is off. No firewall log data is available.',
        'security.port_scans.source_error':
            'The firewall log could not be read. Check the OPNsense connection.',
        'security.port_scans.config_disabled':
            'Port scan detection is off. Turn it on to collect new data.',
        'security.port_scans.settings_title': 'Settings',
        'security.port_scans.enabled': 'Port scan detection',
        'security.port_scans.enabled_hint': 'Collects new data from the firewall log.',
        'security.port_scans.min_ports': 'Minimum ports',
        'security.port_scans.min_ports_hint': 'Distinct ports in the window (5 to 100).',
        'security.port_scans.window_minutes': 'Window in minutes',
        'security.port_scans.window_minutes_hint': 'Time window for counting ports (1 to 60).',
        'security.port_scans.exceptions': 'Exceptions',
        'security.port_scans.exceptions_hint':
            'One IPv4 address or network (CIDR) per line. These addresses are never counted as would-block.',
        'security.port_scans.save': 'Save settings',
        'security.port_scans.saved': 'Port scan settings saved.',
        'security.port_scans.save_failed': 'The settings could not be saved.',
        'security.port_scans.load_failed': 'Port scan data could not be loaded.',
        'security.port_scans.counts_title': 'Would-block decisions',
        'security.port_scans.count_hour': '{0} of {1} in the last hour',
        'security.port_scans.count_day': '{0} of {1} in the last 24 hours',
        'security.port_scans.col_address': 'Address',
        'security.port_scans.col_status': 'Status',
        'security.port_scans.col_ports': 'Ports',
        'security.port_scans.col_first_seen': 'First seen',
        'security.port_scans.col_last_seen': 'Last seen',
        'security.port_scans.empty': 'No port scans found yet.',
        'security.port_scans.status_wouldBlock': 'Would block',
        'security.port_scans.status_limit': 'Limit reached',
        'security.port_scans.status_protected': 'Protected',
        'security.port_scans.reason_exception': 'Exception',
        'security.port_scans.reason_ignored': 'Ignored address',
        'security.port_scans.reason_admin': 'Admin address',
        'security.port_scans.reason_admins_unavailable': 'Admin addresses unavailable',
        'security.port_scans.error_invalid_config': 'The settings are invalid.',
        'security.port_scans.error_invalid_enabled': 'The switch is invalid.',
        'security.port_scans.error_invalid_min_ports': 'Enter a number of ports from 5 to 100.',
        'security.port_scans.error_invalid_window': 'Enter a window from 1 to 60 minutes.',
        'security.port_scans.error_invalid_exceptions':
            'Check the exceptions: one IPv4 address or network per line, at most 100.',
        'security.port_scans.error_unknown_field': 'The settings contain an unknown field.',
        'wazuh.response.block_ip': 'Block address on this device',
        'wazuh.response.lock_user': 'Lock user',
        'wazuh.response.duration': 'Duration',
        'wazuh.response.duration_60': '1 hour',
        'wazuh.response.duration_480': '8 hours',
        'wazuh.response.duration_1440': '24 hours',
        'wazuh.response.confirm_title': 'Hand over to Wazuh?',
        'wazuh.response.confirm_block': 'The address {0} will be blocked on this device for {1}. The block ends by itself; before that it can only be lifted on the device.',
        'wazuh.response.confirm_lock': 'The user {0} will be locked on this device for {1}. The block ends by itself; before that it can only be lifted on the device.',
        'wazuh.response.private_warning': 'This is an internal address. The block also affects devices inside the network.',
        'wazuh.response.private_confirm': 'I understand this is an internal address',
        'wazuh.response.handed_over': 'Handed over to Wazuh',
        'wazuh.response.failed': 'Wazuh refused the request.',
        'wazuh.response.note': 'Wazuh will carry out the request as soon as the device picks it up.',
        'security.blocks.wazuh_title': 'Wazuh device blocks',
        'security.blocks.wazuh_empty': 'No Wazuh blocks.',
        'security.blocks.wazuh_sent': 'Handed over to Wazuh',
        'security.blocks.wazuh_pending': 'Being sent',
        'security.blocks.wazuh_error': 'Error',
        'security.blocks.wazuh_remaining': '{0}',
        'security.blocks.wazuh_block_ip': 'Block address',
        'security.blocks.wazuh_lock': 'Lock user',
        'security.blocks.wazuh_note': 'Ends by itself after the time; before that only on the device.',
        'security.automation.state_off': 'Automation is off',
        'security.automation.state_on': 'Automation is on',
        'security.automation.master_hint': 'Off by default. New rules start as trial runs.',
        'security.automation.enable': 'Turn on',
        'security.automation.disable': 'Turn off',
        'security.automation.enable_confirm': 'Turn the automation on? Active rules may then block automatically.',
        'security.automation.disable_confirm': 'Turn the automation off?',
        'security.automation.no_rules': 'No rules yet.',
        'security.automation.rules_title': 'Rules',
        'security.automation.add_rule': 'New rule',
        'security.automation.edit': 'Edit',
        'security.automation.delete': 'Delete',
        'security.automation.delete_confirm': 'Delete this rule?',
        'security.automation.dry_run': 'Trial run',
        'security.automation.active': 'Active',
        'security.automation.activate': 'Activate',
        'security.automation.activate_confirm': 'Activate this rule? It may then block automatically.',
        'security.automation.deactivate': 'Back to trial run',
        'security.automation.emergency': 'Turn automation off and lift automatic blocks',
        'security.automation.emergency_confirm': 'This turns the automation off and lifts all automatic blocks. Wazuh blocks end by themselves.',
        'security.automation.emergency_done': 'Automation off, {0} automatic blocks lifted.',
        'security.automation.next_allowed': 'Still possible: {0} blocks this hour, {1} today',
        'security.automation.log_empty': 'Nothing happened yet.',
        'security.automation.log_dry_run': 'Would have blocked {0} for {1} (rule: {2}).',
        'security.automation.log_applied': 'Blocked {0} for {1} (rule: {2}).',
        'security.automation.log_refused': 'Not blocked: {0} (rule: {1}, reason: {2}).',
        'security.automation.log_limit': 'Not executed (rule: {0}, reason: {1}).',
        'security.automation.log_unknown': 'Unknown result (rule: {0}).',
        'security.automation.log_error': 'Error (rule: {0}, reason: {1}).',
        'security.automation.log_started': 'Started (rule: {0}).',
        'security.automation.action_device_internet': 'internet access of the device',
        'security.automation.action_device_dns': 'DNS of the device',
        'security.automation.action_remote_ip': 'attacker address',
        'security.automation.action_wazuh_block_ip': 'attacker address on the device',
        'security.automation.sentence': 'On {0} at {1} or higher: block the {2} for {3}.',
        'security.automation.duration_60': '1 hour',
        'security.automation.duration_480': '8 hours',
        'security.automation.duration_1440': '24 hours',
        'security.automation.form_name': 'Name',
        'security.automation.form_types': 'Incident types',
        'security.automation.form_severity': 'Minimum severity',
        'security.automation.form_action': 'Action',
        'security.automation.form_device': 'Only this device',
        'security.automation.form_subject': 'Subject contains (empty = any)',
        'security.automation.form_duration': 'Duration',
        'security.automation.form_save': 'Save',
        'security.automation.form_cancel': 'Cancel',
        'security.automation.save_failed': 'Saving failed.',
        'security.automation.load_failed': 'The automation could not be loaded.',
        'security.automation.account_lock_note': 'Account locking is never automated.',
        'security.automation.all_devices': 'All devices',
        'security.automation.log_title': 'Log',
        'security.automation.emergency_failed': 'Automation off. {0} automatic blocks lifted, {1} could not be lifted.',
        'security.automation.error_invalid_enabled': 'The on/off switch is missing or invalid.',
        'security.automation.error_invalid_rules': 'The rules are missing or invalid.',
        'security.automation.error_too_many_rules': 'Too many rules. Keep at most 20.',
        'security.automation.error_duplicate_rule_id': 'Two rules have the same id.',
        'security.automation.error_invalid_rule': 'A rule is incomplete or invalid.',
        'security.automation.error_invalid_action': 'The action is unknown.',
        'security.automation.error_invalid_types': 'The incident types are missing or invalid.',
        'security.automation.error_invalid_severity': 'The minimum severity is invalid.',
        'security.automation.error_invalid_device': 'The device is invalid.',
        'security.automation.error_invalid_subject': 'The subject filter is invalid.',
        'security.automation.error_invalid_duration': 'The duration is invalid.',
        'security.automation.error_invalid_combination': 'This combination of action, types and severity is not allowed.',
        'security.automation.error_new_rule_not_dry_run': 'A new rule must start as a trial run.',
        'security.automation.error_unknown_rule_id': 'The rule id is unknown.',
        'security.automation.error_activation_not_confirmed': 'Activation was not confirmed.',
        'security.automation.error_unknown_field': 'An unknown field was sent.',
        'security.automation.error_unknown_rule_field': 'A rule has an unknown field.',
        'security.automation.error_rules_file_invalid': 'The saved automation file is damaged.',
        'security.automation.log_reason_invalid_kind': 'The kind of block is unknown.',
        'security.automation.log_reason_invalid_target': 'The target cannot be blocked.',
        'security.automation.log_reason_invalid_duration': 'The duration is invalid.',
        'security.automation.log_reason_unknown_device': 'The device is unknown.',
        'security.automation.log_reason_no_addresses': 'The device has no address.',
        'security.automation.log_reason_not_configured': 'Blocking is not set up.',
        'security.automation.log_reason_allowlist_mode': 'The DNS filter is in allowlist mode.',
        'security.automation.log_reason_already_blocked': 'It is already blocked.',
        'security.automation.log_reason_already_blocked_elsewhere': 'It is already blocked elsewhere.',
        'security.automation.log_reason_protected_device': 'This device must not be blocked.',
        'security.automation.log_reason_requester_unknown': 'The requester is unknown.',
        'security.automation.log_reason_backend_failed': 'The backend did not accept the request.',
        'security.automation.log_reason_protection_unavailable': 'Protection could not be checked, so nothing was blocked.',
        'security.automation.log_reason_invalid_action': 'The action is unknown.',
        'security.automation.log_reason_invalid_index': 'The finding index is invalid.',
        'security.automation.log_reason_invalid_id': 'The finding id is invalid.',
        'security.automation.log_reason_finding_not_found': 'The finding was not found.',
        'security.automation.log_reason_finding_too_old': 'The finding is too old.',
        'security.automation.log_reason_agent_not_found': 'The device was not found in Wazuh.',
        'security.automation.log_reason_agent_inactive': 'The device is not connected.',
        'security.automation.log_reason_agent_version': 'The device version is not supported.',
        'security.automation.log_reason_invalid_address': 'The address is invalid.',
        'security.automation.log_reason_protected_address': 'The address must not be blocked.',
        'security.automation.log_reason_private_requires_confirm': 'An internal address needs confirmation.',
        'security.automation.log_reason_invalid_user': 'The user name is invalid.',
        'security.automation.log_reason_unknown_user': 'The user is unknown.',
        'security.automation.log_reason_system_account': 'System accounts must not be locked.',
        'security.automation.log_reason_last_admin': 'The last admin must not be locked.',
        'security.automation.log_reason_inventory_unknown': 'The device inventory is unknown.',
        'security.automation.log_reason_duplicate': 'It already exists.',
        'security.automation.log_reason_rate_limited': 'Too many requests in a short time.',
        'security.automation.log_reason_no_finding': 'No finding with an address was found.',
        'security.automation.log_reason_limit_reached': 'The limit for this hour or day is reached.',
        'security.automation.log_reason_unconfirmed': 'Wazuh did not confirm the request.',
        'security.automation.log_reason_write_failed': 'Wazuh did not accept the request.',
        'security.automation.log_reason_unknown': 'Something went wrong.',
        'security.blocks.wazuh_unknown': 'Unclear whether Wazuh received the request',
        'security.tab_audit': 'Change log',
        'security.tab_posture': 'Check',
        'security.tab_settings': 'Settings',
        'security.time.seconds_ago': '{0} s ago',
        'security.time.minutes_ago': '{0} min ago',
        'security.time.hours_ago': '{0} h ago',
        'security.time.days_ago': '{0} d ago',
        'security.time.days_ago_one': '1 day ago',
        'security.time.never': 'Never',
        'security.value.yes': 'Yes',
        'security.value.no': 'No',
        'security.severity.high': 'High',
        'security.severity.medium': 'Medium',
        'security.severity.low': 'Low',
        'security.incidents.open': 'open',
        'security.incidents.filter_status': 'Status',
        'security.incidents.filter_severity': 'Severity',
        'security.incidents.filter_search': 'Search',
        'security.incidents.search_placeholder': 'Device, IP or domain',
        'security.incidents.status_open': 'Open',
        'security.incidents.status_acknowledged': 'Acknowledged',
        'security.incidents.status_all': 'All',
        'security.incidents.severity_all': 'All severities',
        'security.incidents.acknowledge': 'Acknowledge',
        'security.incidents.acknowledged': 'Acknowledged',
        'security.incidents.reopen': 'Reopen',
        'security.incidents.mute_device': 'Ignore on this device',
        'security.incidents.mute_everywhere': 'Ignore everywhere',
        'security.incidents.mute_everywhere_title': 'Ignore this incident everywhere?',
        'security.incidents.mute_everywhere_message':
            'Future reports of this type are suppressed everywhere. You can remove the rule at any time below.',
        'security.incidents.ack_all': 'Acknowledge all',
        'security.incidents.ack_all_title': 'Acknowledge all open incidents?',
        'security.incidents.ack_all_message':
            'They stay in the list but no longer count as open.',
        'security.incidents.ack_all_toast': 'All incidents acknowledged.',
        'security.incidents.acknowledged_toast': 'Incident acknowledged.',
        'security.incidents.reopened_toast': 'Incident reopened.',
        'security.incidents.muted_toast': 'Ignore rule saved.',
        'security.incidents.action_failed': 'The action failed.',
        'security.incidents.actions': 'Actions',
        'security.incidents.disable_ids_rule': 'Switch rule off in OPNsense',
        'security.incidents.disable_ids_rule_title': 'Switch rule {0} off?',
        'security.incidents.disable_ids_rule_message':
            'This applies to all devices. The firewall will no longer report this attack, and you can switch the rule back on here.',
        'security.incidents.disable_ids_rule_toast': 'Rule switched off.',
        'security.incidents.block_remote': 'Block attacker address',
        'security.incidents.block_dns': 'Block DNS',
        'security.incidents.block_internet': 'Block internet',
        'security.incidents.opnsense_not_configured_reason':
            'OPNsense is not set up yet, so this is not available.',
        'security.incidents.attacker_alias_missing_reason':
            'No attacker alias is set up, so this is not available.',
        'security.ids_rules.title': 'Disabled IDS rules',
        'security.ids_rules.mode_detect':
            'The OPNsense only reports attacks, it does not block them.',
        'security.ids_rules.mode_off': 'The IDS is off.',
        'security.ids_rules.mode_prevent': 'The IDS blocks attacks.',
        'security.ids_rules.mode_unknown': 'The IDS mode could not be read.',
        'security.ids_rules.empty': 'No rule is switched off by the dashboard.',
        'security.ids_rules.reenable': 'Switch back on',
        'security.ids_rules.reapply': 'Apply again',
        'security.ids_rules.current_enabled': 'On',
        'security.ids_rules.current_disabled': 'Off',
        'security.ids_rules.current_unknown': 'Unknown',
        'security.ids_rules.disabled_by': 'Switched off by {0}',
        'security.ids_rules.load_failed': 'The disabled rules could not be loaded.',
        'security.ids_rules.reenabled_toast': 'Rule switched back on.',
        'security.ids_rules.reapplied_toast': 'Rules applied again.',
        'security.ids_rules.action_failed': 'The action failed.',
        'security.incidents.last_seen': 'Last seen {0}',
        'security.incidents.event_count': '{0} events',
        'security.incidents.details': 'Details',
        'security.incidents.diagnose': 'Open diagnosis',
        'security.incidents.empty_open': 'No open incidents',
        'security.incidents.empty_filtered': 'No incidents match the filters',
        'security.incidents.empty_desc': 'The monitor has not found anything suspicious.',
        'security.incidents.empty_incomplete':
            'The monitor is off or not running, so this list may be incomplete.',
        'security.incidents.load_failed': 'The incidents could not be loaded.',
        'security.incidents.monitor_off_title': 'Security monitor is off',
        'security.incidents.monitor_off_desc':
            'No queries are analyzed and no incidents are collected.',
        'security.incidents.monitor_off_button': 'Open settings',
        'security.incidents.not_running': 'Monitoring is not running properly',
        'security.incidents.not_running_desc':
            'The last run failed or is more than 5 minutes ago. Check the backend and the log.',
        'security.incidents.last_success': 'Last successful run',
        'security.incidents.last_error': 'Last error',
        'security.incidents.truncated':
            'Not all queries could be analyzed. The result may be incomplete.',
        'security.incidents.mutes_title': 'Active ignore rules ({0})',
        'security.incidents.mute_any_subject': 'Any subject',
        'security.incidents.mute_scope_everywhere': 'Everywhere',
        'security.incidents.mute_scope_device': 'Only on {0}',
        'security.incidents.remove_mute': 'Remove',
        'security.incidents.mute_removed': 'Ignore rule removed.',
        'security.incidents.mute_remove_failed': 'The ignore rule could not be removed.',
        'security.incident_type.malware': 'Malware or phishing domain',
        'security.incident_type.malware_hint':
            'A device tried to reach a known malicious domain. Check the device for malware and keep Safe Browsing on.',
        'security.incident_type.dnsBypass': 'DNS bypass attempt',
        'security.incident_type.dnsBypass_hint':
            'A device contacted a DoH, VPN or Tor service. Such apps skip your DNS filter; block or remove them if you do not use them.',
        'security.incident_type.dnsDirect': 'Direct DNS access',
        'security.incident_type.dnsDirect_hint':
            'A device sent DNS queries past your server. Redirect port 53 and 853 to the DNS server or block them at the firewall.',
        'security.incident_type.tunneling': 'Possible DNS tunnel',
        'security.incident_type.tunneling_hint':
            'Many random subdomains point to one domain. That looks like data smuggling; check the device.',
        'security.incident_type.queryAnomaly': 'Unusual query volume',
        'security.incident_type.queryAnomaly_hint':
            'This device asked far more often than usual. Look for an update loop or a compromised device.',
        'security.incident_type.nxdomainAnomaly': 'Many failed lookups',
        'security.incident_type.nxdomainAnomaly_hint':
            'This device asked for domains that do not exist. Often adware or a misconfigured app; check the device.',
        'security.incident_type.quietDeviceNewDomain': 'New domain on a quiet device',
        'security.incident_type.quietDeviceNewDomain_hint':
            'A device with a stable set of domains suddenly asked for a new one. Verify that the device is behaving normally.',
        'security.incident_type.newDomainBurst': 'Many new domains',
        'security.incident_type.newDomainBurst_hint':
            'One device asked for many never-seen domains within an hour. Check whether that fits the purpose of the device.',
        'security.incident_type.ids': 'IDS alert',
        'security.incident_type.ids_hint':
            'A rule matched the traffic. That is not always an attack: some rules only note unusual traffic. Read the explanation and check the signature.',
        'security.ids_explain.malware.title': 'Known malware',
        'security.ids_explain.malware.meaning':
            'The traffic matches a pattern of known malware or its control server. This does not prove that a device is infected.',
        'security.ids_explain.malware.action':
            'If the traffic came from one of your devices, check it with a virus scanner.',
        'security.ids_explain.coinminer.title': 'Crypto mining',
        'security.ids_explain.coinminer.meaning':
            'The traffic looks like cryptocurrency mining. A mining program could be running on a device.',
        'security.ids_explain.coinminer.action':
            'If the traffic came from one of your devices, check which program is mining and stop it if you did not start it.',
        'security.ids_explain.phishing.title': 'Phishing',
        'security.ids_explain.phishing.meaning':
            'The traffic matches a known phishing page or phishing kit. Someone could be trying to steal passwords or data.',
        'security.ids_explain.phishing.action':
            'Check which device contacted the address and whether anyone entered data there. Change affected passwords if needed.',
        'security.ids_explain.exploit.title': 'Exploit attempt',
        'security.ids_explain.exploit.meaning':
            'The traffic looks like an attempt to abuse a weakness in a service or device. This does not prove that the weakness was used.',
        'security.ids_explain.exploit.action':
            'Check that the affected service is up to date and close the port if you do not need it.',
        'security.ids_explain.exploit_kit.title': 'Attack website',
        'security.ids_explain.exploit_kit.meaning':
            'The traffic matches a website that tries to attack the visitor’s browser, or a current attack campaign. Opening it could be dangerous.',
        'security.ids_explain.exploit_kit.action':
            'Do not open the site, and check whether a device visited it. Update the browser if it did.',
        'security.ids_explain.web_attack.title': 'Web attack attempt',
        'security.ids_explain.web_attack.meaning':
            'The request looks like an attempt to attack a web application or a database. This does not prove that anything changed.',
        'security.ids_explain.web_attack.action':
            'Check the web application and its log for the time of the alert, and make sure it is up to date.',
        'security.ids_explain.web_client.title': 'Dangerous web content',
        'security.ids_explain.web_client.meaning':
            'The web content looks like it tries to attack a browser or its plugins. This does not prove that the browser was affected.',
        'security.ids_explain.web_client.action':
            'Check whether a device opened the page and update the browser and its plugins.',
        'security.ids_explain.attack_response.title': 'Possible attack result',
        'security.ids_explain.attack_response.meaning':
            'The reply is typical after a successful attack. This could also have another cause, so check the device carefully.',
        'security.ids_explain.attack_response.action':
            'Check the device carefully: look for new programs, new accounts and unusual activity.',
        'security.ids_explain.scan.title': 'Port scan',
        'security.ids_explain.scan.meaning':
            'Someone is probing for open ports or services. This is very common from the internet and is often automatic.',
        'security.ids_explain.scan.action':
            'If it comes from the internet and the port is closed, you do not need to do anything. If it comes from one of your devices, check that device.',
        'security.ids_explain.reputation.title': 'Address on a blocklist',
        'security.ids_explain.reputation.meaning':
            'The remote address is on a public blocklist. This says nothing about the content of the traffic.',
        'security.ids_explain.reputation.action':
            'Check whether the address belongs to a service you use. Block it only if it does not.',
        'security.ids_explain.tor.title': 'Tor address',
        'security.ids_explain.tor.meaning':
            'The remote address belongs to the Tor network. This is not harmful by itself.',
        'security.ids_explain.tor.action':
            'You usually do not need to do anything. Check only if you do not expect Tor traffic in your network.',
        'security.ids_explain.dos.title': 'Overload attempt',
        'security.ids_explain.dos.meaning':
            'The traffic looks like an attempt to overload a service. This does not prove that the service stopped.',
        'security.ids_explain.dos.action':
            'Check whether the service is still answering and whether the traffic has stopped.',
        'security.ids_explain.dyn_dns.title': 'Dynamic DNS',
        'security.ids_explain.dyn_dns.meaning':
            'A dynamic DNS name was contacted. Legitimate uses are common, and malware uses dynamic DNS too.',
        'security.ids_explain.dyn_dns.action':
            'Check which device used the name and whether that fits what the device normally does.',
        'security.ids_explain.abused_service.title': 'Abused service',
        'security.ids_explain.abused_service.meaning':
            'A legitimate service such as remote access, a tunnel or file hosting was used. Attackers also use these services.',
        'security.ids_explain.abused_service.action':
            'Check which device used the service and whether you started it.',
        'security.ids_explain.adware.title': 'Advertising or unwanted software',
        'security.ids_explain.adware.meaning':
            'The traffic matches advertising or unwanted software. This is annoying, but it is not proof of malware.',
        'security.ids_explain.adware.action':
            'Check which device shows it and remove the program if you do not want it.',
        'security.ids_explain.policy.title': 'Not wanted here',
        'security.ids_explain.policy.meaning':
            'This is not an attack. It is a kind of use that some networks do not want, for example chat, games or peer-to-peer sharing.',
        'security.ids_explain.policy.action':
            'Decide whether this use is allowed in your network and block it only if you want to.',
        'security.ids_explain.info.title': 'Just a hint',
        'security.ids_explain.info.meaning':
            'This is only a noteworthy hint and is often harmless, for example an unusual user agent or a fingerprint.',
        'security.ids_explain.info.action':
            'You can usually ignore it. Take a closer look only if the same hint keeps appearing.',
        'security.ids_explain.protocol.title': 'Unusual protocol use',
        'security.ids_explain.protocol.meaning':
            'The traffic is an unusual or suspicious use of a basic protocol such as DNS, FTP or Telnet. This does not prove an attack.',
        'security.ids_explain.protocol.action':
            'Check which device sent it and whether that fits what the device normally does.',
        'security.ids_explain.retired.title': 'Old rule',
        'security.ids_explain.retired.meaning':
            'This is an outdated rule, so false alarms are likely. The traffic does not need to be dangerous.',
        'security.ids_explain.retired.action':
            'You can usually ignore it. Check the rule only if you want to switch it off.',
        'security.ids_explain.decoder.title': 'Malformed packet',
        'security.ids_explain.decoder.meaning':
            'Suricata itself saw malformed or unexpected packets. This is usually a technical oddity, not an attack.',
        'security.ids_explain.decoder.action':
            'You usually do not need to do anything. Check only if the same oddity keeps appearing from one device.',
        'security.ids_explain.abuse_ch.title': 'Known malware address',
        'security.ids_explain.abuse_ch.meaning':
            'The traffic matches the abuse.ch list of known malware servers or files. This does not prove that a device is infected.',
        'security.ids_explain.abuse_ch.action':
            'Check which device contacted it. If the traffic came from your device, check it with a virus scanner.',
        'security.ids_explain.unknown.title': 'No short explanation',
        'security.ids_explain.unknown.meaning':
            'No short explanation is available for this signature yet. Look at the rule facts below for more detail.',
        'security.ids_explain.unknown.action':
            'Open the details and read the rule facts, or check the signature in OPNsense.',
        'security.ids_rule_info.title': 'Rule facts from OPNsense',
        'security.ids_rule_info.loading': 'Loading rule facts…',
        'security.ids_rule_info.load_failed': 'The rule facts could not be loaded.',
        'security.ids_rule_info.empty': 'No rule facts available for this rule.',
        'security.ids_rule_info.label_classtype': 'Class',
        'security.ids_rule_info.label_severity': 'Severity',
        'security.ids_rule_info.label_confidence': 'Confidence',
        'security.ids_rule_info.label_malware_family': 'Malware family',
        'security.ids_rule_info.label_affected_product': 'Affected product',
        'security.ids_rule_info.label_attack_target': 'Attack target',
        'security.ids_rule_info.label_created': 'Created',
        'security.ids_rule_info.label_updated': 'Updated',
        'security.ids_rule_info.label_cves': 'CVE',
        'security.ids_rule_info.label_references': 'References',
        'security.ids_rule_info.label_mitre': 'MITRE technique',
        'security.incident_type.loginAttack': 'Login attack',
        'security.incident_type.loginAttack_hint':
            'Repeated failed dashboard logins from one address. The address is locked for a while; use a strong password.',
        'security.incident_type.newOpenPort': 'New open port',
        'security.incident_type.newOpenPort_hint':
            'A service on one of your devices opened a port it did not have before. Check whether that service is wanted and close it if not.',
        'security.incident_type.certificateExpiring': 'Certificate expiring',
        'security.incident_type.certificateExpiring_hint':
            'A certificate you watch expires soon. Renew it at the provider before it becomes invalid.',
        'security.incident_type.newPortForward': 'New port forward',
        'security.incident_type.newPortForward_hint':
            'A new or changed port forward appeared on OPNsense. Check whether you created it and whether it should be reachable from the internet.',
        'security.incident_type.danglingDns': 'Dangling DNS record',
        'security.incident_type.danglingDns_hint':
            'A CNAME target no longer exists. A third party could take over that name; remove or fix the record.',
        'security.incident_type.newCertificate': 'New certificate for your domain',
        'security.incident_type.newCertificate_hint':
            'A certificate transparency log reported a new certificate from an issuer you did not see for this domain before. Check that you ordered it.',
        'security.incident_type.honeypotHit': 'Honeypot contact',
        'security.incident_type.honeypotHit_hint':
            'Someone connected to one of the decoy ports of the dashboard. The dashboard sent and stored nothing. Check whether the source belongs to your network.',
        'security.incident_type.syslogLogin': 'Login attack in the logs',
        'security.incident_type.syslogLogin_hint':
            'A device reported repeated failed logins or a successful login after several failures. Check the device and change the password if needed.',
        'security.incident_type.uploadSpike': 'Unusually high upload',
        'security.incident_type.uploadSpike_hint':
            'A device sent far more data through the firewall than usual. Check whether a backup, cloud sync or a compromised device explains it.',
        'security.incident_type.wazuhFinding': 'Wazuh: important finding',
        'security.incident_type.wazuhFinding_hint':
            'The Wazuh agent on a device reported a finding you have not marked as normal. Open the Wazuh page, read the rule and decide whether it is expected. It is not proof of an attack.',
        'security.incident_type.wazuhOffline': 'Wazuh: agent silent',
        'security.incident_type.wazuhOffline_hint':
            'A device has not reported to Wazuh for more than a day. Check whether it is switched off or offline; if it should be running, check the agent service.',
        'security.incident_type.wazuhNewPort': 'Wazuh: new open port',
        'security.incident_type.wazuhNewPort_hint':
            'A new port opened on a device and is reachable from the network. This can be a new program. Check whether you installed something, and close the port again if you do not need it. This is not proof of an attack.',
        'security.incident_type.wazuhNewUser': 'Wazuh: new user',
        'security.incident_type.wazuhNewUser_hint':
            'A new account that can log in appeared on a device, or an existing account became an admin. This can be a new user. Check whether you or someone else created it, and remove it if you do not recognise it. This is not proof of an attack.',
        'security.incident_type.wazuhExceptionRemoved': 'Wazuh: exceptions removed automatically',
        'security.incident_type.wazuhExceptionRemoved_hint':
            'The dashboard removed its exceptions in Wazuh because event traffic dropped to zero. Recording is on again. Check the Wazuh page to see what was removed.',
        'security.detail.reason': 'Reason',
        'security.detail.transport': 'Transport',
        'security.detail.process': 'Process',
        'security.detail.user': 'User',
        'security.detail.admin': 'Admin',
        'security.detail.count': 'Count',
        'security.detail.source': 'Source',
        'security.detail.category': 'Category',
        'security.detail.blocked': 'Blocked',
        'security.detail.uniqueSubdomains': 'Unique subdomains',
        'security.detail.txtShare': 'TXT share (%)',
        'security.detail.domains': 'Domains',
        'security.detail.knownDomains': 'Known domains',
        'security.detail.current': 'Current',
        'security.detail.usual': 'Usual',
        'security.detail.sid': 'Signature ID',
        'security.detail.action': 'Action',
        'security.detail.remote': 'Remote address',
        'security.detail.port': 'Port',
        'security.detail.issuer': 'Issuer',
        'security.detail.daysLeft': 'Days left',
        'security.detail.selfSigned': 'Self-signed',
        'security.detail.nameMatches': 'Name matches',
        'security.detail.target': 'Target',
        'security.detail.protocol': 'Protocol',
        'security.detail.destinationPort': 'External port',
        'security.detail.localPort': 'Internal port',
        'security.detail.commonName': 'Name in certificate',
        'security.detail.failures': 'Failed attempts',
        'security.detail.sourceMasked': 'Source not identifiable',
        'security.detail.agent': 'Agent',
        'security.detail.agentId': 'Agent ID',
        'security.detail.level': 'Level',
        'security.detail.ruleId': 'Rule ID',
        'security.detail.folder': 'Folder',
        'security.detail.example': 'Example',
        'security.detail.lastSeen': 'Last seen',
        'security.detail.hours': 'Hours',
        'security.detail.sender': 'Reporting device',
        'security.detail.service': 'Service',
        'security.detail.bytes': 'Data volume',
        'security.detail.median': 'Usual amount',
        'security.detail.day': 'Day',
        'security.domains.learning':
            'Learning until {0}: the monitor is getting to know the usual domains.',
        'security.domains.off_title': 'Detection of new domains is off',
        'security.domains.off_desc': 'New domains are not recorded.',
        'security.domains.monitor_off_title': 'Security monitor is off',
        'security.domains.monitor_off_desc': 'No new domains are recorded.',
        'security.domains.open_settings': 'Open settings',
        'security.domains.search': 'Search domain or device',
        'security.domains.count': '{0} of {1} domains',
        'security.domains.col_domain': 'Domain',
        'security.domains.col_device': 'Device',
        'security.domains.col_first_seen': 'First seen',
        'security.domains.col_actions': 'Actions',
        'security.domains.empty': 'No new domains',
        'security.domains.empty_filtered': 'No domains match the search.',
        'security.domains.load_failed': 'The new domains could not be loaded.',
        // Devices & manual blocks
        'devices.title': 'Devices',
        'devices.subtitle': 'Approving is only a marker and does not change network access.',
        'devices.load_failed': 'The devices could not be loaded.',
        'devices.search': 'Search',
        'devices.search_placeholder': 'Name, IP, MAC, vendor or owner',
        'devices.filter_approval': 'Approval',
        'devices.approval_new': 'New',
        'devices.approval_approved': 'Approved',
        'devices.approval_rejected': 'Rejected',
        'devices.filter_type': 'Type',
        'devices.count': 'Devices: {0} of {1}',
        'devices.empty': 'No devices yet. The list fills up as soon as devices are seen.',
        'devices.empty_filtered': 'No devices match the filters.',
        'devices.approve_all': 'Approve all',
        'devices.approve_all_title': 'Approve all new devices?',
        'devices.approve_all_message':
            'Approve new devices? This affects {0}. Approval only sets a marker and does not change network access.',
        'devices.approve_all_toast': 'New devices approved.',
        'devices.approve_failed': 'The devices could not be approved.',
        'devices.col_name': 'Device',
        'devices.col_type': 'Type',
        'devices.col_vendor': 'Vendor',
        'devices.col_ip': 'IP',
        'devices.col_last_seen': 'Last activity',
        'devices.col_approval': 'Approval',
        'devices.col_incidents': 'Open incidents',
        'devices.badge_dns': 'DNS blocked',
        'devices.badge_internet': 'Internet blocked',
        'devices.incidents_none': 'None',
        'devices.incidents_count': '{0} open',
        'devices.random_mac_hint':
            'Private MAC address: the device may show up again as new later.',
        'devices.detail_title': 'Device: {0}',
        'devices.field_custom_name': 'Name',
        'devices.field_type': 'Type',
        'devices.field_owner': 'Owner',
        'devices.field_notes': 'Notes',
        'devices.field_approval': 'Approval',
        'devices.field_mac': 'MAC address',
        'devices.field_addresses': 'Addresses',
        'devices.field_first_seen': 'First seen',
        'devices.field_sources': 'Sources',
        'devices.type_none': 'Not set',
        'devices.save': 'Save changes',
        'devices.saved': 'Changes saved.',
        'devices.save_failed': 'The changes could not be saved.',
        'devices.delete': 'Delete device',
        'devices.delete_title': 'Delete this device?',
        'devices.delete_message':
            'The device is removed from the list. If it is seen again, it comes back as new.',
        'devices.deleted': 'Device deleted.',
        'devices.delete_failed': 'The device could not be deleted.',
        'devices.delete_blocked_hint': 'Lift the active block first.',
        'devices.blocks_title': 'Active blocks',
        'devices.blocks_empty': 'No active blocks.',
        'devices.open_device': 'Open device',
        'devices.unblock': 'Lift',
        'devices.unblocked': 'Block lifted.',
        'devices.unblock_failed': 'The block could not be lifted.',
        'devices.address_last_seen': 'Last seen {0}',
        'devices.address_never': 'Never seen',
        'devices.sources_none': 'None',
        'devices.source.adguard': 'AdGuard',
        'devices.source.technitium': 'Technitium',
        'devices.source.opnsense': 'OPNsense',
        'devices.source.arp': 'ARP',
        'devices.source.dns': 'DNS',
        'devices.type.computer': 'Computer',
        'devices.type.phone': 'Phone',
        'devices.type.tablet': 'Tablet',
        'devices.type.tv': 'TV',
        'devices.type.iot': 'Smart home',
        'devices.type.camera': 'Camera',
        'devices.type.printer': 'Printer',
        'devices.type.server': 'Server',
        'devices.type.network': 'Network',
        'devices.type.console': 'Console',
        'devices.type.other': 'Other',
        'devices.error_unknown_device':
            'This device is no longer in the list. Reload the page.',
        'devices.error_invalid_custom_name': 'The name is too long (max. 64 characters).',
        'devices.error_invalid_owner': 'The owner is too long (max. 64 characters).',
        'devices.error_invalid_notes': 'The notes are too long (max. 500 characters).',
        'devices.error_invalid_type': 'This device type is not known.',
        'devices.error_invalid_approval': 'This approval state is not known.',
        'devices.error_generic': 'The action failed. Nothing was changed.',
        'blocks.create_domain': 'Block domain',
        'blocks.create_dns': 'Block DNS',
        'blocks.create_internet': 'Block internet',
        'blocks.create_remote': 'Block attacker address',
        'blocks.explain_domain':
            'The domain and all its subdomains are blocked for every device.',
        'blocks.explain_dns':
            'The device stops getting answers from the DNS server. Connections straight to IP addresses still work.',
        'blocks.explain_internet':
            'The firewall blocks the device. For this, a block rule for the alias must be set up on the OPNsense.',
        'blocks.explain_remote':
            'The firewall blocks this address for everyone. For this, a block rule for the attacker alias must be set up on the OPNsense.',
        'blocks.target': 'Applies to',
        'blocks.duration': 'Duration',
        'blocks.duration_1h': '1 hour',
        'blocks.duration_8h': '8 hours',
        'blocks.duration_24h': '24 hours',
        'blocks.duration_until_lifted': 'Until you lift it',
        'blocks.created': '{0}: done.',
        'blocks.internet_off':
            'Internet blocks are off. Set up the block alias in the OPNsense settings first.',
        'blocks.internet_off_link': 'Open settings',
        'blocks.remote_off':
            'Remote blocks are off. Set up the attacker alias in the OPNsense settings first.',
        'blocks.kind_domain': 'Domain',
        'blocks.kind_deviceDns': 'DNS',
        'blocks.kind_deviceInternet': 'Internet',
        'blocks.kind_remoteIp': 'Attacker address',
        'blocks.state_active': 'Active',
        'blocks.state_applying': 'Being applied',
        'blocks.state_remove_failed': 'Lifting failed, will retry',
        'blocks.state_awaiting_address': 'Waiting for a new address',
        'blocks.state_expired': 'Expired',
        'blocks.remaining_forever': 'Until you lift it',
        'blocks.remaining_minutes': '{0} min left',
        'blocks.remaining_hours': '{0} h left',
        'blocks.remaining_days': '{0} d left',
        'blocks.empty': 'No active blocks. Nothing is blocked automatically.',
        'blocks.empty_automation_on': 'No active blocks.',
        'blocks.automation_by': 'Automation: {0}',
        'blocks.load_failed': 'The blocks could not be loaded.',
        'blocks.count': 'Active blocks: {0}',
        'blocks.col_kind': 'Kind',
        'blocks.col_target': 'Target',
        'blocks.col_created_by': 'Created by',
        'blocks.col_since': 'Since',
        'blocks.col_remaining': 'Remaining',
        'blocks.col_state': 'State',
        'blocks.unblock': 'Lift',
        'blocks.unblock_title': 'Lift this block?',
        'blocks.unblock_message': '{0} is allowed again right away. Nothing else changes.',
        'blocks.unblocked': 'Block lifted.',
        'blocks.unblock_failed': 'The block could not be lifted.',
        'blocks.error_invalid_kind': 'This kind of block is not known. Nothing was changed.',
        'blocks.error_invalid_target':
            'This target cannot be blocked. Check the name and try again.',
        'blocks.error_invalid_target_remote':
            'This address cannot be blocked (internal or reserved address).',
        'blocks.error_invalid_duration':
            'This duration is not allowed. Pick one of the choices.',
        'blocks.error_unknown_device':
            'This device is no longer in the list. Reload the page.',
        'blocks.error_no_addresses':
            'The device has no current address right now. Try again once it has been seen.',
        'blocks.error_not_configured':
            'Internet blocks need the block alias in the OPNsense settings. Set it up first.',
        'blocks.error_allowlist_mode':
            'An allowlist is active in AdGuard. AdGuard ignores blocked clients while it is on, so turn the allowlist off first.',
        'blocks.error_already_blocked': 'This block already exists. Nothing was changed.',
        'blocks.error_already_blocked_elsewhere':
            'The block already exists in the backend and was not created here. It was left untouched.',
        'blocks.error_protected_device':
            'This device must not be blocked. It is your own device, the DNS server, the firewall or marked as protected.',
        'blocks.error_requester_unknown':
            'The address of this request is unknown. Reload the page and try again.',
        'blocks.error_backend_failed':
            'The backend did not answer. The block was not set. Check the connection and try again.',
        'blocks.error_protection_unavailable':
            'The protection data could not be checked. Nothing was blocked.',
        'blocks.error_not_found': 'This incident is no longer available. Reload the page.',
        'blocks.error_block_file_invalid':
            'The block list is damaged and could not be read. Nothing was changed.',
        'blocks.error_unknown_block': 'This block no longer exists. Reload the page.',
        'blocks.error_unknown': 'The action failed. Nothing was changed.',
        'security.audit.note':
            'Changes made directly in the AdGuard or Technitium interface do not appear here.',
        'security.audit.col_time': 'Time',
        'security.audit.col_user': 'User',
        'security.audit.col_ip': 'IP',
        'security.audit.col_action': 'Action',
        'security.audit.col_result': 'Result',
        'security.audit.col_summary': 'Summary',
        'security.audit.result_ok': 'OK',
        'security.audit.result_failed': 'Failed',
        'security.audit.empty': 'No changes logged yet.',
        'security.audit.load_failed': 'The change log could not be loaded.',
        'security.audit.summary.action': 'Action',
        'security.audit.summary.setting': 'Setting',
        'security.audit.summary.enabled': 'Enabled',
        'security.audit.summary.domain': 'Domain',
        'security.audit.summary.name': 'Name',
        'security.audit.summary.zone': 'Zone',
        'security.audit.summary.type': 'Type',
        'security.audit.summary.ip': 'IP',
        'security.audit.summary.mac': 'MAC',
        'security.audit.summary.hostname': 'Hostname',
        'security.audit.summary.answer': 'Answer',
        'security.audit.summary.rule': 'Rule',
        'security.audit.summary.url': 'URL',
        'security.audit.summary.whitelist': 'Whitelist',
        'security.audit.summary.protection': 'Protection',
        'security.audit.summary.duration': 'Duration',
        'security.audit.summary.durationMinutes': 'Duration (min)',
        'security.audit.summary.filterUrl': 'Filter URL',
        'security.audit.summary.interval': 'Interval',
        'security.audit.summary.id': 'ID',
        'security.audit.summary.scope': 'Scope',
        'security.audit.summary.otherFields': 'Other fields',
        'security.audit.summary.incidentId': 'Incident',
        'security.audit.summary.sid': 'Rule',
        'security.audit.summary.attackerAlias': 'Attacker alias',
        'security.audit.action.adguard.cache_clear': 'Clear cache',
        'security.audit.action.adguard.client': 'Client settings',
        'security.audit.action.adguard.config': 'AdGuard settings',
        'security.audit.action.adguard.dhcp': 'AdGuard DHCP',
        'security.audit.action.adguard.filtering': 'Filtering',
        'security.audit.action.adguard.forward_rule': 'Forwarding rule',
        'security.audit.action.adguard.import': 'Import blocklists from CSV',
        'security.audit.action.adguard.predefined_lists': 'Predefined blocklists',
        'security.audit.action.adguard.protection': 'DNS protection',
        'security.audit.action.adguard.querylog': 'Clear query log',
        'security.audit.action.adguard.rewrite': 'Rewrite rule',
        'security.audit.action.adguard.services': 'Blocked services',
        'security.audit.action.adguard.services_schedule': 'Service schedule',
        'security.audit.action.auth.login': 'Login',
        'security.audit.action.auth.login_failed': 'Failed login',
        'security.audit.action.cache.update': 'Cache maintenance',
        'security.audit.action.cloudflare.record': 'Cloudflare record',
        'security.audit.action.cloudflare.zone': 'Cloudflare zone',
        'security.audit.action.diagnose.unblock': 'Unblock',
        'security.audit.action.import.adguard': 'Import from AdGuard',
        'security.audit.action.opnsense.config': 'OPNsense settings',
        'security.audit.action.security.config': 'Security settings',
        'security.audit.action.security.incidents': 'Security incidents',
        'security.audit.action.security.mutes': 'Ignore rules',
        'security.audit.action.security.ids_rule': 'IDS rule',
        'security.audit.action.security.ids_rule_enable': 'IDS rule back on',
        'security.audit.action.system.backup': 'Backup',
        'security.audit.action.system.cloudflare_config': 'Cloudflare settings',
        'security.audit.action.system.dyndns': 'DynDNS',
        'security.audit.action.system.notifications': 'Notification settings',
        'security.audit.action.system.restore': 'Restore',
        'security.audit.action.technitium.dhcp_scope': 'DHCP scope',
        'security.audit.action.technitium.record': 'DNS record',
        'security.audit.action.technitium.zone': 'DNS zone',
        'security.audit.action.zones.zone': 'Zone',
        'security.posture.all_ok': 'All checks passed.',
        'security.posture.problem_count': '{0} checks need attention.',
        'security.posture.empty': 'No checks available.',
        'security.posture.load_failed': 'The checks could not be loaded.',
        'security.posture.variables': 'Variables: {0}',
        'security.posture.stale_filters': '{0} blocklists are older than 7 days.',
        'security.posture.unknown_hint':
            'The backend could not be asked. Check that it is reachable and reload.',
        'security.posture.status_ok': 'OK',
        'security.posture.status_warning': 'Warning',
        'security.posture.status_critical': 'Critical',
        'security.posture.status_unknown': 'Unknown',
        'security.posture.check.defaultPassword': 'No default passwords',
        'security.posture.check.weakPassword': 'Strong admin password',
        'security.posture.check.authSecret': 'Unique AUTH_SECRET',
        'security.posture.check.authDisabled': 'Login required',
        'security.posture.check.protection': 'DNS protection enabled',
        'security.posture.check.safeBrowsing': 'Safe Browsing enabled',
        'security.posture.check.threatList': 'Threat blocklist enabled',
        'security.posture.check.filterAge': 'Blocklists up to date',
        'security.posture.check.queryLog': 'Query log usable',
        'security.posture.check.dnssec': 'DNSSEC enabled',
        'security.posture.check.opnsenseTls': 'OPNsense TLS verified',
        'security.posture.fix.defaultPassword':
            'Set ADMIN_PASSWORD, ADGUARD_PASS and TECHNITIUM_PASSWORD in .env to long, unique values, then run docker compose up -d.',
        'security.posture.fix.weakPassword':
            'Use an ADMIN_PASSWORD with at least 12 characters.',
        'security.posture.fix.authSecret':
            'Generate a secret with openssl rand -base64 32 and put it into AUTH_SECRET in .env, then run docker compose up -d. Everyone has to log in again.',
        'security.posture.fix.authDisabled':
            'Remove AUTH_DISABLED=true from .env, then run docker compose up -d.',
        'security.posture.fix.protection':
            'Enable DNS protection in AdGuard Home under Filters -> General.',
        'security.posture.fix.safeBrowsing':
            'Enable Safe Browsing in AdGuard Home under Filters -> General.',
        'security.posture.fix.threatList':
            'Add a threat-intelligence blocklist in AdGuard Home under Filters -> DNS blocklists.',
        'security.posture.fix.filterAge':
            'Update your blocklists in AdGuard Home under Filters -> DNS blocklists.',
        'security.posture.fix.queryLog':
            'Enable the query log and turn off client IP anonymization in AdGuard Home under Settings -> General.',
        'security.posture.fix.dnssec':
            'Enable DNSSEC in AdGuard Home under Settings -> DNS settings.',
        'security.posture.fix.opnsenseTls':
            'Use a valid certificate for OPNsense or stop skipping TLS verification in the OPNsense settings.',
        'security.settings.monitor_title': 'Security monitor',
        'security.settings.enabled': 'Monitor security events',
        'security.settings.enabled_desc':
            'Analyzes new DNS queries and collects incidents. No query log is copied.',
        'security.settings.detectors_title': 'Detectors',
        'security.settings.opnsense_ok': 'Connected',
        'security.settings.opnsense_error': 'Error',
        'security.settings.opnsense_unconfigured': 'Not set up',
        'security.settings.opnsense_hint':
            'The API user needs the privileges for IDS alerts and the firewall log. The firewall rule must have logging enabled.',
        'security.settings.limits_title': 'Thresholds & retention',
        'security.settings.learning_days': 'Learning phase (days)',
        'security.settings.learning_days_hint':
            'New domains are only reported after this time.',
        'security.settings.quiet_limit': 'Quiet device limit',
        'security.settings.quiet_limit_hint':
            'A device with at most this many known domains counts as quiet.',
        'security.settings.burst_threshold': 'New domains per hour',
        'security.settings.burst_threshold_hint':
            'Raises an incident when one device reaches this many in an hour.',
        'security.settings.retention_days': 'Retention (days)',
        'security.settings.retention_days_hint':
            'Incidents and new domains are deleted after this time.',
        'security.settings.notify_severity': 'Notify from severity',
        'security.settings.notify_severity_hint':
            'Only incidents at or above this severity are sent.',
        'security.settings.ignored_ips': 'Ignored IP addresses',
        'security.settings.ignored_ips_hint':
            'One per line. Enter the IP of the DNS server host itself, otherwise its own upstream traffic may be reported as direct DNS access.',
        'security.settings.save': 'Save security settings',
        'security.settings.saving': 'Saving...',
        'security.settings.saved': 'Security settings saved.',
        'security.settings.save_failed': 'The security settings could not be saved.',
        'security.settings.load_failed': 'The security settings could not be loaded.',
        'security.settings.turn_off_title': 'Turn off the security monitor?',
        'security.settings.turn_off_message':
            'No new incidents are detected. The learned domains and all incidents are deleted.',
        'security.settings.turn_off_confirm': 'Turn off',
        'security.settings.turn_off_new_domains_title': 'Turn off new domain detection?',
        'security.settings.turn_off_new_domains_message':
            'The learned domains are deleted. After turning it on again, a new learning phase starts.',
        'security.settings.error.invalid_learning_days':
            'The learning phase must be between 1 and 30 days.',
        'security.settings.error.invalid_quiet_limit':
            'The quiet device limit must be between 5 and 200.',
        'security.settings.error.invalid_burst_threshold':
            'The threshold must be between 10 and 500 domains.',
        'security.settings.error.invalid_retention':
            'Retention must be between 1 and 365 days.',
        'security.settings.error.invalid_severity': 'Pick a valid severity.',
        'security.settings.error.invalid_ip':
            'Every line must be a valid IP address (max. 100).',
        'security.detector.malware': 'Malware domains',
        'security.detector.malware_desc': 'Safe Browsing hits and known threat domains.',
        'security.detector.bypass': 'DNS bypass',
        'security.detector.bypass_desc': 'DoH, VPN, Tor and relay services.',
        'security.detector.tunneling': 'DNS tunnels',
        'security.detector.tunneling_desc': 'Many random subdomains under one domain.',
        'security.detector.anomaly': 'Query anomalies',
        'security.detector.anomaly_desc':
            'Far more queries or NXDOMAIN answers than usual.',
        'security.detector.newDomains': 'New domains',
        'security.detector.newDomains_desc':
            'Domains nobody in the network asked for before.',
        'security.detector.opnsenseIds': 'OPNsense IDS',
        'security.detector.opnsenseIds_desc': 'Suricata alerts from the firewall.',
        'security.detector.opnsenseFirewall': 'OPNsense firewall log',
        'security.detector.opnsenseFirewall_desc':
            'Direct DNS access past the DNS server.',
        'nav.wazuh': 'Device protection (Wazuh)',
        'wazuh.title': 'Device protection (Wazuh)',
        'wazuh.subtitle': 'See at a glance whether your computers are safe.',
        'wazuh.docs_link': 'Setup guide (GitHub)',
        'wazuh.intro_title': 'What is Wazuh?',
        'wazuh.intro_text': 'Wazuh watches your computers: it checks files, programs and settings, and reports problems. This page turns those reports into plain language. Wazuh never blocks anything.',
        'wazuh.requirements': 'You need a Wazuh 5 server on its own machine or VM: at least 8 GB RAM, 2 cores and 50 GB disk.',
        'wazuh.requirements_hint': 'The setup guide explains how to install it.',
        'wazuh.not_configured': 'Not connected yet',
        'wazuh.tab_overview': 'Overview',
        'wazuh.tab_vulnerabilities': 'Security holes',
        'wazuh.tab_storage': 'Storage',
        'wazuh.tab_add': 'Add device',
        'wazuh.tab_monitoring': 'Monitoring',
        'wazuh.tab_connection': 'Connection',
        'wazuh.devices.upgrade_unsupported': 'For this system, an update is only possible on the device itself.',
        'wazuh.devices.groups_unavailable': 'Groups are not available right now.',
        'wazuh.devices.outdated_unavailable': 'Update status is not available right now.',
        'wazuh.health.quiet_agents': '{0} active devices have had no event for 24 h.',
        'wazuh.error.locked_source': 'This source is built into Wazuh and cannot be changed.',
        'wazuh.error.protected_integration': 'This source protects the basics. Confirm the warning first.',
        'wazuh.error.count_changed': 'The preview count has changed. Show the preview again.',
        'wazuh.error.upgrade_unsupported': 'For this system, an update is only possible on the device itself.',
        'wazuh.sources.protected_warning': '“{0}” protects the basics. Switching it off can blind important detection. Are you sure?',
        'wazuh.storage.family_rules': 'Rules and threat data',
        'wazuh.storage.retention_current': 'Running on {0}; {1} streams still queued.',
        'wazuh.storage.retention_failed': 'Retention failed: {0}',
        'wazuh.storage.retention_skipped_disk': 'Skipped: the disk is above 90 % full.',
        'wazuh.tab_devices': 'Manage devices',
        'wazuh.tab_sources': 'Sources',
        'dashboard.status_wazuh_health': 'Wazuh health could not be checked',
        'dashboard.status_wazuh_health_down': 'Wazuh has a health problem',
        'security.incident_type.wazuhHealth': 'Wazuh: health problem',
        'security.incident_type.wazuhHealth_hint': 'The same Wazuh health problem appeared in two checks in a row.',
        'security.incident_type.containerLoop': 'Container keeps restarting',
        'security.incident_type.containerLoop_hint':
            'On this device a container starts again and again, about {0} times per hour. Find it with docker ps -a and docker events. This dashboard never restarts or stops containers.',
        'security.incident_type.diskSpace': 'Disk space nearly full',
        'security.incident_type.diskSpace_hint':
            'A storage area on this device is at {0}%. Free up space on the device. The incident clears below 88%.',
        'security.detail.perHour': 'Starts per hour',
        'security.detail.mount': 'Storage area',
        'security.detail.usedPercent': 'Used',
        'security.detail.daysUntilFull': 'Full in about',
        'security.detail.topContainer': 'Most frequent container',
        'security.detail.topCount': 'Events for it',
        'security.detail.kind': 'Type',
        'security.detail.containersKnown': 'Container name known',
        'security.detail.containers': 'Containers',
        'wazuh.ops.title': 'Operating checks',
        'wazuh.ops.unavailable': 'Not available right now.',
        'wazuh.ops.no_data': 'No data yet. The check runs every five minutes.',
        'wazuh.ops.checked': 'Checked {0}.',
        'wazuh.ops.feature.docker': 'Docker',
        'wazuh.ops.feature.fileIntegrity': 'File monitoring',
        'wazuh.ops.feature.inventory': 'Inventory',
        'wazuh.ops.feature.rootkit': 'Rootkit check',
        'wazuh.ops.feature.configCheck': 'Configuration check',
        'wazuh.ops.status.delivering': 'delivering data',
        'wazuh.ops.status.silent': 'on, but nothing arrives',
        'wazuh.ops.status.unknown': 'not available',
        'wazuh.ops.status.off': 'off',
        'wazuh.ops.status.not_applicable': 'No Docker on this device',
        'wazuh.ops.reason.source_off': 'The “docker” source is switched off in Wazuh.',
        'wazuh.ops.reason.source_unknown': 'Could not check whether the “docker” source is switched on.',
        'wazuh.ops.reason.python_module_missing': 'The Python module “docker” is probably missing on the device.',
        'wazuh.ops.reason.no_data': 'Switched on, but no data arrived in the last 24 hours.',
        'wazuh.ops.reason.no_state': 'No inventory data has been received from this device yet. Check whether the agent is up to date and restart it.',
        'wazuh.ops.reason.check_unavailable': 'The check could not be read.',
        'wazuh.ops.next.source_off': 'Switch the source on here, then wait a little.',
        'wazuh.ops.next.python_module_missing': 'Install the module on the device, then restart the agent there.',
        'wazuh.ops.next.source_unknown': 'Check the “docker” source under Sources.',
        'wazuh.ops.next.no_data': 'Check the setting on the device and wait a little.',
        'wazuh.ops.next.no_state': 'Check the setting on the device and wait a little.',
        'wazuh.ops.next.check_unavailable': 'Check again later.',
        'wazuh.ops.enable_docker_source': 'Switch on the “docker” source',
        'wazuh.ops.enable_docker_source_confirm': 'Switch on the “docker” source in Wazuh? Docker events will then be recorded.',
        'wazuh.ops.enable_docker_source_done': 'The “docker” source is on.',
        'wazuh.ops.enable_docker_source_failed': 'The source could not be switched on.',
        'wazuh.ops.copy': 'Copy',
        'wazuh.ops.copy_command': 'Copy command',
        'wazuh.ops.storage_title': 'Storage space',
        'wazuh.ops.storage_empty': 'No storage data yet.',
        'wazuh.ops.storage_warn': 'Almost full',
        'wazuh.ops.storage_network': 'network storage',
        'wazuh.ops.storage_local': 'local storage',
        'wazuh.ops.days_until_full': 'full in about {0} days',
        'wazuh.ops.forecast_unknown': 'forecast: not enough data yet',
        'wazuh.ops.container_title': 'Container restarts',
        'wazuh.ops.container_active': 'A container keeps restarting on this device.',
        'wazuh.ops.container_per_hour': 'about {0} times per hour',
        'wazuh.ops.container_top': 'Most often: {0}',
        'wazuh.ops.container_unknown_top': 'Which container? Run these on the device:',
        'wazuh.ops.container_find_intro': 'Find the container on the device:',
        'wazuh.ops.monitoring_title': 'Monitoring',
        'wazuh.ops.monitoring_intro': 'Switched-on features should deliver data every day.',
        'wazuh.ops.overview_disk_line': '{0}: {1} is {2}% full',
        'wazuh.ops.overview_container_line': '{0}: a container keeps restarting (about {1} times per hour)',
        'wazuh.ops.overview_silent_line': '{0}: {1} is on, but nothing arrives',
        'wazuh.device.tab_storage': 'Storage',
        'wazuh.device.tab_monitoring': 'Monitoring',
        'wazuh.todo.silent_monitoring': '{0}: {1} switched on, but nothing arrives',
        'wazuh.todo.silent_monitoring_how': 'Open the device and check the monitoring under Monitoring.',
        'wazuh.error.invalid_agent_id': 'The device number is not valid.',
        'wazuh.error.invalid_group': 'The group name is not valid.',
        'wazuh.error.manager_agent': 'The manager itself cannot be changed here.',
        'wazuh.error.agent_not_found': 'The device was not found.',
        'wazuh.error.group_not_found': 'The group was not found.',
        'wazuh.error.group_protected': 'The group “default” cannot be deleted.',
        'wazuh.error.group_not_empty': 'The group still has devices. Remove them first.',
        'wazuh.error.not_outdated': 'The device is not outdated.',
        'wazuh.error.already_member': 'The device is already in this group.',
        'wazuh.error.not_member': 'The device is not in this group.',
        'wazuh.error.group_exists': 'A group with this name already exists.',
        'wazuh.error.not_supported': 'Wazuh does not accept this change for this source.',
        'wazuh.error.not_verified': 'The change could not be verified. Check the source again.',
        'wazuh.error.retention_running': 'A deletion is still running. Try again later.',
        'wazuh.error.cancel_failed': 'The deletion could not be cancelled. It is still running.',
        'wazuh.error.invalid_retention': 'Choose 30, 90, 180 or 365 days.',
        'wazuh.error.invalid_index': 'This index cannot be deleted.',
        'wazuh.error.disk_full': 'The disk is too full for this now.',
        'wazuh.health.title': 'Wazuh health',
        'wazuh.health.manager': 'Manager',
        'wazuh.health.indexer': 'Indexer',
        'wazuh.health.disk': 'Disk space',
        'wazuh.health.growth': 'Growth per day',
        'wazuh.health.growth_too_few': 'Not enough data yet.',
        'wazuh.health.days_until_full': 'Full in about {0} days',
        'wazuh.health.rules': 'Rule updates',
        'wazuh.health.rules_ok': 'Up to date',
        'wazuh.health.rules_behind': 'Rule updates are behind',
        'wazuh.health.last_event': 'Last event',
        'wazuh.health.unavailable': 'not available',
        'wazuh.health.state_ok': 'OK',
        'wazuh.health.state_info': 'Note',
        'wazuh.health.state_warn': 'Warning',
        'wazuh.health.state_problem': 'Problem',
        'wazuh.health.state_unknown': 'not available',
        'wazuh.health.disk_used': '{0} of {1} used ({2} %)',
        'wazuh.health.yellow_note': 'Yellow is normal with one indexer node.',
        'wazuh.health.checked': 'Checked {0}',
        'wazuh.devices.title': 'Manage devices',
        'wazuh.devices.desc': 'Restart, update or remove devices. Changes are checked again afterwards.',
        'wazuh.devices.restart': 'Restart',
        'wazuh.devices.restart_confirm': 'Restart the agent on {0}? The device stays online; only the agent stops briefly.',
        'wazuh.devices.restart_done': 'Agent restarted.',
        'wazuh.devices.upgrade': 'Update',
        'wazuh.devices.upgrade_confirm': 'Update the agent on {0} to the manager version? The update runs in the background.',
        'wazuh.devices.upgrade_started': 'Update started',
        'wazuh.devices.upgrade_waiting': 'Waiting for the new version…',
        'wazuh.devices.upgrade_done': 'The device now has the new version.',
        'wazuh.devices.outdated': 'Update available',
        'wazuh.devices.remove': 'Remove',
        'wazuh.devices.remove_confirm': 'Remove {0} from Wazuh? This deletes the device from the manager. The agent on the device must then be uninstalled too, or it will try to reconnect.',
        'wazuh.devices.remove_type_hint': 'Type the device name to confirm: {0}',
        'wazuh.devices.remove_uninstall': 'Afterwards, uninstall the agent on the device too (Debian/Ubuntu: dpkg -r wazuh-agent).',
        'wazuh.devices.remove_done': 'Device removed.',
        'wazuh.devices.groups_title': 'Groups',
        'wazuh.devices.groups_desc': 'Devices can be in several groups. The monitoring settings of all their groups are combined.',
        'wazuh.devices.create_group': 'Create group',
        'wazuh.devices.create_group_hint': 'Name, for example “server”. Only letters, numbers and - _ . are allowed.',
        'wazuh.devices.delete_group': 'Delete group',
        'wazuh.devices.delete_group_confirm': 'Delete the group {0}? It must be empty first.',
        'wazuh.devices.delete_group_type_hint': 'Type the group name to confirm: {0}',
        'wazuh.devices.add_to_group': 'Add to group',
        'wazuh.devices.remove_from_group': 'Remove from group',
        'wazuh.devices.multi_group_note': 'This device is in several groups. The settings are combined.',
        'wazuh.devices.loading': 'Loading devices…',
        'wazuh.devices.no_devices': 'No devices yet.',
        'wazuh.devices.prev': 'Previous',
        'wazuh.devices.next': 'Next',
        'wazuh.devices.page': 'Page {0} of {1}',
        'wazuh.devices.version': 'Version',
        'wazuh.devices.group': 'Group',
        'wazuh.devices.load_failed': 'Devices could not be loaded.',
        'wazuh.sources.title': 'Log sources',
        'wazuh.sources.desc': 'Switch sources on or off. A source also needs its log file collected on the device — see the guide for the needed <localfile> block.',
        'wazuh.sources.suggested': 'Suggested',
        'wazuh.sources.search_placeholder': 'Search all sources…',
        'wazuh.sources.search_hint': 'The other sources only appear here when you search.',
        'wazuh.sources.locked': 'Built into Wazuh — locked',
        'wazuh.sources.needs_localfile': 'Also collect the log file on the device.',
        'wazuh.sources.docs_link': 'Which <localfile> block is needed',
        'wazuh.sources.enabled': 'On',
        'wazuh.sources.disabled': 'Off',
        'wazuh.sources.toggle_failed': 'The source could not be changed.',
        'wazuh.sources.load_failed': 'Sources could not be loaded.',
        'wazuh.sources.no_results': 'No source found.',
        'wazuh.sources.category': 'Category',
        'wazuh.sources.pending': 'Applied; Wazuh is still reloading.',
        'wazuh.storage.title': 'Storage',
        'wazuh.storage.desc': 'How much space the data takes. Old data from Wazuh 4.x can be deleted. Wazuh manages its own storage on its own; this rule only deletes old findings.',
        'wazuh.storage.family_findings': 'Findings',
        'wazuh.storage.family_events': 'Events',
        'wazuh.storage.family_inventories': 'Inventories',
        'wazuh.storage.family_old': 'Old data (4.x)',
        'wazuh.storage.family_other': 'Other',
        'wazuh.storage.total': 'Total',
        'wazuh.storage.old_title': 'Old data from Wazuh 4.x',
        'wazuh.storage.old_none': 'No old 4.x data.',
        'wazuh.storage.delete_old': 'Delete',
        'wazuh.storage.delete_confirm': 'Delete the index {0} ({1})? This cannot be undone.',
        'wazuh.storage.delete_type_hint': 'Type “{0}” to confirm.',
        'wazuh.storage.delete_done': 'Index deleted.',
        'wazuh.storage.retention_still_running': 'A deletion is still running on {0}.',
        'wazuh.storage.retention_partial': 'One deletion only partly succeeded.',
        'wazuh.storage.retention_title': 'Delete old findings',
        'wazuh.storage.retention_desc': 'Delete findings older than the chosen age, once a day. Space is freed only gradually.',
        'wazuh.storage.retention_days': 'Older than',
        'wazuh.storage.retention_preview': 'Preview count',
        'wazuh.storage.retention_preview_count': '{0} findings would be deleted.',
        'wazuh.storage.retention_saved': 'Retention saved.',
        'wazuh.storage.retention_never': 'Not run yet.',
        'wazuh.storage.retention_last_run': 'Last run: {0}',
        'wazuh.storage.retention_disk_note': 'Skipped while the disk is above 90 % full.',
        'wazuh.storage.load_failed': 'Storage could not be loaded.',
        'wazuh.storage.unavailable': 'not available',
        'wazuh.features.group': 'Group',
        'wazuh.features.group_hint': 'The switches apply to this group only. “default” is shown first.',
        'wazuh.features.multi_group': 'Devices in several groups combine the settings of all their groups.',
        'wazuh.load_failed': 'Could not load Wazuh.',
        'wazuh.save_failed': 'Could not save.',
        'wazuh.save': 'Save',
        'wazuh.saving': 'Saving…',
        'wazuh.saved': 'Saved.',
        'wazuh.test': 'Test',
        'wazuh.testing': 'Testing…',
        'wazuh.test_ok': 'Works.',
        'wazuh.test_failed': 'Did not work.',
        'wazuh.refresh': 'Refresh',
        'wazuh.setup.step1_title': 'Step 1: connect to the Wazuh manager',
        'wazuh.setup.step1_desc': 'The manager is the control centre. Use the API on port 55000.',
        'wazuh.setup.step2_title': 'Step 2: connect to the indexer (optional, but recommended)',
        'wazuh.setup.step2_desc': 'The indexer stores findings and vulnerabilities, usually on port 9200. Without it every device stays grey and shows no findings.',
        'wazuh.setup.step3_title': 'Step 3: address for the devices',
        'wazuh.setup.step3_desc': 'This is the address the agents use to reach the manager. It must be in the manager certificate.',
        'wazuh.setup.connection_title': 'Connection',
        'wazuh.setup.indexer_skip': 'Leave empty to skip the indexer.',
        'wazuh.setup.indexer_skipped': 'Skipped. Without the indexer there are no findings and no vulnerabilities, and every light stays grey.',
        'wazuh.setup.ca_explained': 'The CA certificate is the manager ID card; with it the dashboard can check that it really talks to your server.',
        'wazuh.setup.ca_vs_skip': 'Choose the CA certificate. Only tick “do not verify” when you have no certificate at hand, for example during a first test.',
        'wazuh.setup.skip_tls_warning': 'Warning: without verification anyone in the network could pretend to be your Wazuh server. Use it only for a short test.',
        'wazuh.setup.required': 'Please fill this in.',
        'wazuh.setup.finish': 'Save connection',
        'wazuh.field.api_url': 'Manager address',
        'wazuh.field.api_url_hint': 'For example https://192.168.1.20:55000',
        'wazuh.field.api_user': 'Manager user',
        'wazuh.field.api_password': 'Manager password',
        'wazuh.field.secret_saved': 'Saved. Leave empty to keep it.',
        'wazuh.field.indexer_url': 'Indexer address',
        'wazuh.field.indexer_url_hint': 'For example https://192.168.1.20:9200',
        'wazuh.field.indexer_user': 'Indexer user',
        'wazuh.field.indexer_password': 'Indexer password',
        'wazuh.field.ca_pem': 'CA certificate (PEM)',
        'wazuh.field.ca_pem_hint': 'Paste the contents of root-ca.pem. Several certificates are allowed.',
        'wazuh.field.ca_pem_saved': 'A certificate is stored. Leave empty to keep it.',
        'wazuh.field.skip_tls': 'Do not verify the certificate',
        'wazuh.field.agent_address': 'Address for the agents',
        'wazuh.field.agent_address_hint': 'IP address or host name, for example 192.168.1.20',
        'wazuh.error.not_configured': 'Wazuh is not set up yet.',
        'wazuh.error.unreachable': 'The server cannot be reached. Check the address and the network.',
        'wazuh.error.tls_untrusted': 'The certificate is not trusted. Paste the CA certificate.',
        'wazuh.error.tls_wrong_host': 'The certificate belongs to another name. Use the address that is written in the certificate.',
        'wazuh.error.bad_credentials': 'User name or password is wrong.',
        'wazuh.error.missing_permission': 'This user may not do that. Use a user with more rights.',
        'wazuh.error.unsupported_version': 'This is not a Wazuh 5 server. Only Wazuh 5.x is supported.',
        'wazuh.error.address_not_in_certificate': 'The address for the devices is not in the manager certificate. Add it and create the certificates again.',
        'wazuh.error.rate_limited': 'The server is busy. Wait a moment and try again.',
        'wazuh.error.invalid_response': 'The server answered in an unexpected way.',
        'wazuh.error.invalid_api_url': 'The manager address must start with https://.',
        'wazuh.error.invalid_indexer_url': 'The indexer address must start with https://.',
        'wazuh.error.invalid_api_user': 'Please enter a manager user.',
        'wazuh.error.invalid_indexer_user': 'The indexer user is too long.',
        'wazuh.error.invalid_indexer_credentials': 'The indexer needs a user and a password.',
        'wazuh.error.invalid_agent_address': 'Enter an IP address or a host name, nothing else.',
        'wazuh.error.invalid_ca': 'This is not a valid PEM certificate.',
        'wazuh.error.invalid_settings': 'The switches could not be read.',
        'wazuh.error.foreign_config': 'The Wazuh configuration was edited by hand. The dashboard will not overwrite it.',
        'wazuh.error.unknown_agent': 'This device is not known to Wazuh.',
        'wazuh.error.invalid_id': 'Invalid device number.',
        'wazuh.error.invalid_input': 'Please check the entry and try again.',
        'wazuh.error.no_findings': 'No matching findings were found.',
        'wazuh.error.not_uniform': 'The findings are not all the same. No exception can be built.',
        'wazuh.error.level_too_high': 'High and critical findings can never be stopped.',
        'wazuh.error.unknown_level': 'The severity of some findings is unknown. No exception can be built.',
        'wazuh.error.protected_source': 'This source is protected. No exception can be built.',
        'wazuh.error.unsupported_value': 'A value contains characters that are not allowed.',
        'wazuh.error.missing_folder': 'A folder is needed for file findings.',
        'wazuh.error.covers_important': 'This would also hide high or critical findings.',
        'wazuh.error.limit_reached': 'There are already 20 exceptions.',
        'wazuh.error.name_mismatch': 'The filter in Wazuh does not match. Nothing was changed.',
        'wazuh.error.invalid_state_file': 'The saved exceptions are damaged.',
        'wazuh.error.invalid_ignore_path': 'This folder is not allowed.',
        'wazuh.error.protected_path': 'This folder is a system folder and can never be excluded.',
        'wazuh.error.too_many_ignore_paths': 'Too many folders. At most 100 are allowed.',
        'nav.patchmon': 'Updates',
        'security.audit.action.patchmon.config': 'PatchMon settings',
        'security.audit.action.patchmon.update': 'PatchMon update',
        'wazuh.field.dashboard_url': 'Wazuh web interface (link)',
        'wazuh.field.dashboard_url_hint': 'Only a link, for example https://192.168.1.20:443. The dashboard never requests it.',
        'wazuh.error.invalid_dashboard_url': 'The web interface address must start with https:// and contain no user name, query or fragment.',
        'advanced.patchmon': 'PatchMon',
        'advanced.wazuh_link': 'Wazuh',
        'advanced.not_set_up': 'Not set up yet',
        'patchmon.title': 'Updates (PatchMon)',
        'patchmon.subtitle': 'Open updates on your Linux hosts. You start an update yourself.',
        'patchmon.tab_hosts': 'Hosts',
        'patchmon.tab_connection': 'Connection',
        'patchmon.refresh': 'Refresh',
        'patchmon.open_in_patchmon': 'Open in PatchMon',
        'patchmon.not_configured_title': 'PatchMon is not set up yet',
        'patchmon.not_configured_desc': 'Connect PatchMon first so you can see open updates. Nothing is updated automatically.',
        'patchmon.setup_hint': 'Set up the connection in the Connection tab. You need an API key for reading and a separate PatchMon user for starting updates.',
        'patchmon.load_failed': 'The hosts could not be loaded.',
        'patchmon.save_failed': 'Saving failed. Please try again.',
        'patchmon.saved': 'Connection saved.',
        'patchmon.test': 'Test connection',
        'patchmon.testing': 'Testing…',
        'patchmon.saving': 'Saving…',
        'patchmon.save': 'Save connection',
        'patchmon.test_ok': 'Works.',
        'patchmon.test_failed': 'Does not work.',
        'patchmon.summary.hosts': 'Hosts',
        'patchmon.summary.hosts_security': 'Hosts with security updates',
        'patchmon.summary.open_security': 'Open security updates',
        'patchmon.summary.reboot_needed': 'Hosts needing a reboot',
        'patchmon.host.last_report': 'Last report',
        'patchmon.host.stale': 'Stale',
        'patchmon.host.never': 'Never',
        'patchmon.host.reboot_badge': 'Reboot needed',
        'patchmon.host.security_updates': 'security updates',
        'patchmon.host.updates': 'updates',
        'patchmon.host.packages': 'packages',
        'patchmon.host.load_packages_failed': 'The packages could not be loaded.',
        'patchmon.packages.col_package': 'Package',
        'patchmon.packages.col_installed': 'Installed',
        'patchmon.packages.col_available': 'Available',
        'patchmon.packages.col_security': 'Security',
        'patchmon.packages.security_badge': 'Security',
        'patchmon.packages.none': 'No packages with open updates.',
        'patchmon.packages.no_updates': 'Up to date',
        'patchmon.action.install_security': 'Install security updates',
        'patchmon.action.install_all': 'Install all updates',
        'patchmon.action.update_not_configured': 'Starting updates needs a PatchMon user. Set it up in the Connection tab.',
        'patchmon.action.starting': 'Starting…',
        'patchmon.action.run_active': 'A run is already active for this host.',
        'patchmon.confirm.title_security': 'Install security updates?',
        'patchmon.confirm.title_all': 'Install all updates?',
        'patchmon.confirm.host': 'Host',
        'patchmon.confirm.count': '{0} packages will be updated.',
        'patchmon.confirm.package_list': 'Packages',
        'patchmon.confirm.note_services': 'Services on the host may restart.',
        'patchmon.confirm.note_dependencies': 'Further dependent packages may be updated too.',
        'patchmon.confirm.note_no_rollback': 'There is no automatic rollback.',
        'patchmon.confirm.note_no_reboot': 'There is no automatic reboot. If a reboot is needed, you reboot the host yourself.',
        'patchmon.confirm.note_dns': 'If this host runs the dashboard or the DNS servers, DNS can fail briefly.',
        'patchmon.confirm.start': 'Start update',
        'patchmon.run.status.queued': 'Queued',
        'patchmon.run.status.scheduled': 'Scheduled',
        'patchmon.run.status.running': 'Running',
        'patchmon.run.status.agent_disconnected': 'Agent disconnected',
        'patchmon.run.status.pending_validation': 'Waiting for validation',
        'patchmon.run.status.pending_approval': 'Waiting for approval',
        'patchmon.run.status.validated': 'Validated',
        'patchmon.run.status.approved': 'Approved',
        'patchmon.run.status.completed': 'Completed',
        'patchmon.run.status.failed': 'Failed',
        'patchmon.run.status.cancelled': 'Cancelled',
        'patchmon.run.status.timed_out': 'Timed out',
        'patchmon.run.status.unknown': 'Unknown status',
        'patchmon.run.reboot_required': 'Reboot needed',
        'patchmon.run.output': 'Output',
        'patchmon.run.no_output': 'No output yet.',
        'patchmon.run.error': 'Error',
        'patchmon.run.unknown_result': 'The result is unknown. Check PatchMon before you try again. The update may already have started.',
        'patchmon.run.start_failed': 'The update could not be started.',
        'patchmon.connection.desc': 'PatchMon reads the open updates. Starting an update needs a separate PatchMon user.',
        'patchmon.connection.api_key_desc': 'Use an API key with only the host:get scope. It can only read.',
        'patchmon.connection.user_desc': 'Create a separate PatchMon user only for the dashboard.',
        'patchmon.connection.user_role': 'Give the role only can_view_hosts and can_manage_patching.',
        'patchmon.connection.no_2fa': 'The user must not have two-factor authentication (2FA).',
        'patchmon.connection.read_label': 'Reading (API key)',
        'patchmon.connection.login_label': 'Login (starting updates)',
        'patchmon.field.url': 'PatchMon address',
        'patchmon.field.url_hint': 'For example https://192.168.1.20:8443. http is only allowed for a private IP address.',
        'patchmon.field.api_key': 'API key',
        'patchmon.field.api_key_hint': 'Only the host:get scope.',
        'patchmon.field.api_secret': 'API secret',
        'patchmon.field.username': 'PatchMon user',
        'patchmon.field.username_hint': 'Only for starting updates.',
        'patchmon.field.password': 'User password',
        'patchmon.field.ca_pem': 'CA certificate (PEM)',
        'patchmon.field.ca_pem_hint': 'Paste the CA certificate of PatchMon.',
        'patchmon.field.ca_pem_saved': 'A certificate is stored. Leave empty to keep it.',
        'patchmon.field.skip_tls': 'Do not verify the certificate',
        'patchmon.field.secret_saved': 'Saved. Leave empty to keep it.',
        'patchmon.error.not_configured': 'PatchMon is not set up yet.',
        'patchmon.error.update_not_configured': 'Starting updates is not set up yet. Add a PatchMon user and password in the Connection tab.',
        'patchmon.error.unauthorized': 'The API key was rejected. Check the key and secret.',
        'patchmon.error.forbidden': 'This user may not do that. Check the role of the PatchMon user.',
        'patchmon.error.tfa_required': 'Two-factor authentication is enabled for this user. Use a user without 2FA.',
        'patchmon.error.login_failed': 'User name or password is wrong.',
        'patchmon.error.locked': 'The account is locked. Wait a while and try again.',
        'patchmon.error.run_active': 'A run is already active for this host. Wait until it finishes.',
        'patchmon.error.not_found': 'This host or run is unknown to PatchMon.',
        'patchmon.error.unsupported': 'PatchMon does not support this here. For example, selecting packages is not possible on pacman hosts.',
        'patchmon.error.unreachable': 'PatchMon cannot be reached. Check the address and the network.',
        'patchmon.error.timeout': 'PatchMon did not answer in time.',
        'patchmon.error.tls_error': 'The certificate is not trusted. Paste the CA certificate.',
        'patchmon.error.invalid_response': 'PatchMon answered in an unexpected way.',
        'patchmon.error.invalid_url': 'The address is not allowed. Use https, or http only for a private IP address. No user name, query or fragment.',
        'patchmon.error.invalid_api_key': 'Please enter an API key.',
        'patchmon.error.invalid_username': 'The user name is too long.',
        'patchmon.error.invalid_ca': 'This is not a valid PEM certificate.',
        'patchmon.error.invalid_id': 'Invalid host or run number.',
        'patchmon.error.invalid_input': 'Please check the entry and try again.',
        'patchmon.error.packages_changed': 'The packages have changed. Reload the host and try again.',
        'patchmon.error.nothing_to_update': 'There is nothing to update.',
        'patchmon.error.invalid_package': 'A package name is not allowed.',
        'patchmon.error.too_many_packages': 'Too many packages at once. At most 100 are allowed.',
        'patchmon.error.unknown_result': 'The result is unknown. Check PatchMon before you try again. The update may already have started.',
        'patchmon.reboot.title': 'Reboot needed',
        'patchmon.reboot.reason_flag': 'The system reports: a reboot is needed.',
        'patchmon.reboot.reason_kernel': 'New kernel installed: {0} (still running: {1})',
        'patchmon.reboot.on_device': 'The reboot has to be done on the device itself. The dashboard does not reboot the device.',
        'patchmon.reboot.open_host': 'Open host in PatchMon',
        'patchmon.reboot.terminal_hint': 'In PatchMon, you can start the reboot from the “Terminal” tab.',
        'patchmon.details.title': 'Details',
        'patchmon.details.architecture': 'Architecture',
        'patchmon.details.running_kernel': 'Running kernel',
        'patchmon.details.installed_kernel': 'Installed kernel',
        'patchmon.details.uptime': 'Uptime',
        'patchmon.details.last_boot': 'Last boot',
        'patchmon.details.cpu': 'CPU',
        'patchmon.details.core_one': '1 core',
        'patchmon.details.cores': '{0} cores',
        'patchmon.details.ram': 'RAM',
        'patchmon.details.ram_value': '{0} GB',
        'patchmon.details.disks': 'Disks',
        'patchmon.details.used': '{0}% used',
        'patchmon.details.no_data': 'No details available.',
        'patchmon.history.title': 'History',
        'patchmon.history.none': 'No runs yet.',
        'patchmon.history.not_configured': 'The history needs a PatchMon user. Set it up in the Connection tab.',
        'patchmon.history.type_all': 'All updates',
        'patchmon.history.type_package': 'Selected packages',
        'patchmon.history.type_unknown': 'Update',
        'patchmon.history.scheduled_for': 'Scheduled for {0}',
        'patchmon.history.triggered_by': 'Started by {0}',
        'patchmon.history.packages': '{0} packages',
        'patchmon.history.packages_one': '1 package',
        'patchmon.history.duration_label': 'Duration',
        'patchmon.history.duration_seconds': '{0} s',
        'patchmon.history.duration_minutes': '{0} min {1} s',
        'wazuh.light.red': 'Critical',
        'wazuh.light.yellow': 'Check',
        'wazuh.light.green': 'Good',
        'wazuh.light.grey': 'No data',
        'wazuh.sentence.never_connected': 'Has not connected yet. Start the agent on the device.',
        'wazuh.sentence.no_indexer_data': 'No data yet, because the indexer is off or not reachable. This is not a good sign.',
        'wazuh.sentence.no_data': 'Wazuh has not delivered any data for this device yet.',
        'wazuh.sentence.old_agent':
            'Reports arrive, but no inventory: the agent is still version 4.',
        'wazuh.sentence.critical_findings': '{0} critical findings in the last 7 days. Look at them now.',
        'wazuh.sentence.critical_findings_one': '1 critical finding in the last 7 days. Look at it now.',
        'wazuh.sentence.critical_vulnerabilities': '{0} programs have a critical security hole. Please update.',
        'wazuh.sentence.critical_vulnerabilities_one': '1 program has a critical security hole. Please update.',
        'wazuh.sentence.high_findings': '{0} serious findings in the last 7 days. Please check.',
        'wazuh.sentence.high_findings_one': '1 serious finding in the last 7 days. Please check.',
        'wazuh.sentence.high_vulnerabilities': '{0} programs have a known security hole. Please update.',
        'wazuh.sentence.high_vulnerabilities_one': '1 program has a known security hole. Please update.',
        'wazuh.sentence.disconnected': 'The agent has been offline for more than {0} days.',
        'wazuh.sentence.disconnected_one': 'The agent has been offline for more than 1 day.',
        'wazuh.sentence.not_active': 'The agent is enrolled but not connected right now.',
        'wazuh.sentence.green': 'Everything is fine: the agent is active and reported no problems.',
        'wazuh.status.active': 'active',
        'wazuh.status.disconnected': 'offline',
        'wazuh.status.pending': 'waiting',
        'wazuh.status.never_connected': 'never connected',
        'wazuh.level.critical': 'critical',
        'wazuh.level.high': 'high',
        'wazuh.level.medium': 'medium',
        'wazuh.level.low': 'low',
        'wazuh.level.info': 'info',
        'wazuh.level.informational': 'informational',
        'wazuh.overview.all_good': 'Everything is fine. All devices are green.',
        'wazuh.overview.summary': 'Not everything is fine: {0} red, {1} yellow, {2} grey.',
        'wazuh.overview.counts': '{0} devices with an agent, {1} of them active.',
        'wazuh.overview.manager': 'Manager',
        'wazuh.overview.indexer': 'Indexer',
        'wazuh.overview.ok': 'ok',
        'wazuh.overview.self_ok': 'Wazuh itself: everything is fine.',
        'wazuh.overview.self_problems': 'Wazuh itself: problems with {0}.',
        'wazuh.overview.self_details': 'Details',
        'wazuh.overview.indexer_off': 'not set up',
        'wazuh.overview.devices': 'Devices',
        'wazuh.overview.no_devices': 'No device has an agent yet. Add one under “Add device”.',
        'wazuh.overview.details': 'Show details',
        'wazuh.overview.hide_details': 'Hide details',
        'wazuh.overview.loading_details': 'Loading details…',
        'wazuh.overview.technical': 'Technical details',
        'wazuh.overview.rule': 'Rule',
        'wazuh.overview.cve': 'CVE',
        'wazuh.overview.original_title': 'Original title (English)',
        'wazuh.overview.category': 'Category',
        'wazuh.overview.technique': 'Attack technique',
        'wazuh.overview.what_to_do': 'What to do',
        'wazuh.overview.findings': 'Findings (last 7 days)',
        'wazuh.overview.respond': 'Respond',
        'wazuh.overview.vulnerable_packages': 'Vulnerable programs',
        'wazuh.overview.failed_checks': 'Failed security checks',
        'wazuh.overview.no_findings': 'No findings in the last 7 days.',
        'wazuh.overview.no_vulnerabilities': 'No known vulnerable programs.',
        'wazuh.overview.no_checks': 'No failed checks.',
        'wazuh.overview.package': 'Program',
        'wazuh.overview.version': 'Version',
        'wazuh.overview.count': 'Count',
        'wazuh.overview.level': 'Level',
        'wazuh.overview.agent': 'Device',
        'wazuh.overview.last_seen': 'Last seen',
        'wazuh.overview.unknown_rule': 'Unknown rule',
        'wazuh.overview.never': 'never',
        'wazuh.overview.disconnected_note': 'The agent is not connected. Findings can be out of date.',
        'wazuh.overview.block_note': 'Wazuh does not block anything on its own. Only you block, or the automation if you switch it on.',
        'wazuh.overview.error_part': 'This part has a problem: {0}',
        'wazuh.add.title': 'Add a device',
        'wazuh.add.desc': 'Choose the system, give the device a name and run the command once on that device.',
        'wazuh.add.platform': 'System',
        'wazuh.add.platform_windows': 'Windows',
        'wazuh.add.platform_debian': 'Linux: Debian, Ubuntu',
        'wazuh.add.platform_fedora': 'Linux: Fedora, RHEL',
        'wazuh.add.platform_macos': 'macOS (Apple silicon only)',
        'wazuh.add.name': 'Name of the device',
        'wazuh.add.name_hint': '2 to 64 characters: letters, digits, dot, dash, underscore.',
        'wazuh.add.generate': 'Create command',
        'wazuh.add.generating': 'Creating…',
        'wazuh.add.command_title': 'Run this on the device',
        'wazuh.add.admin_shell': 'Open PowerShell as administrator first.',
        'wazuh.add.copy': 'Copy',
        'wazuh.add.copied': 'Copied.',
        'wazuh.add.token_note': 'The command is valid for 24 hours and for one device only.',
        'wazuh.add.token_once': 'It is shown once. If you lose it, create a new one.',
        'wazuh.add.waiting': 'Waiting for the device to appear…',
        'wazuh.add.found': 'The device is connected.',
        'wazuh.add.not_found': 'Not there yet. Check that the command ran without an error.',
        'wazuh.add.timeout': 'Gave up waiting. You can reload the page later.',
        'wazuh.add.unsupported': 'Cameras, TVs and phones cannot run the agent. Only computers are supported.',
        'wazuh.add.version_unknown': 'The manager version is unknown, so no command can be built. Test the manager connection first.',
        'wazuh.add.error': 'The command could not be created.',
        'wazuh.features.title': 'What Wazuh should watch',
        'wazuh.features.desc': 'These switches apply to all devices in the default group. Nothing is written until you save.',
        'wazuh.features.fileIntegrity': 'Watch files',
        'wazuh.features.fileIntegrity_desc': 'Wazuh notices when important files change.',
        'wazuh.features.watchDownloads': 'Watch download folders',
        'wazuh.features.watchDownloads_desc': 'New files in the download folders are checked right away. Needs the file watch.',
        'wazuh.features.rootkit': 'Look for rootkits',
        'wazuh.features.rootkit_desc': 'Looks for hidden attackers on the system.',
        'wazuh.features.configCheck': 'Check security settings',
        'wazuh.features.configCheck_desc': 'Compares the settings with a known-good checklist.',
        'wazuh.features.inventory': 'Record installed programs',
        'wazuh.features.inventory_desc': 'Needed to find known security holes in programs.',
        'wazuh.features.docker': 'Watch Docker (Linux only)',
        'wazuh.features.docker_desc': 'Reports changes to containers. Off by default.',
        'wazuh.features.save': 'Save monitoring',
        'wazuh.features.saved': 'Monitoring saved. Devices apply it within a few minutes.',
        'wazuh.features.foreign_title': 'This file was edited by hand',
        'wazuh.features.foreign_text': 'The dashboard does not overwrite hand-edited Wazuh configurations. Edit the file in Wazuh, or reset it to the empty template, to use these switches.',
        'wazuh.features.read_only': 'Read only',
        'wazuh.features.never_written': 'Not saved yet.',
        'wazuh.features.ignore_title': 'Folders not monitored',
        'wazuh.features.ignore_hint':
            'Applies only to this group. Findings that are already collected stay visible.',
        'wazuh.features.ignore_warning':
            'File changes in these folders will then no longer be reported by Wazuh, not even by an attacker.',
        'wazuh.features.top_folders': 'Show the folders with the most findings',
        'wazuh.features.top_folders_loading': 'Loading the folders…',
        'wazuh.features.top_folders_empty': 'No file findings in the last 24 hours.',
        'wazuh.features.top_folders_load_failed': 'The folders could not be loaded.',
        'wazuh.features.top_folders_add': 'Add folder',
        'wazuh.features.top_folders_added': 'Folder added. It only takes effect after “Save monitoring”.',
        'wazuh.features.ignore_empty': 'No folders excluded yet.',
        'wazuh.features.ignore_placeholder': '/mnt/volumes/docker_data',
        'wazuh.features.ignore_add': 'Add folder',
        'wazuh.features.ignore_remove': 'Remove',
        'wazuh.connection.title': 'Connection to Wazuh',
        'wazuh.connection.desc': 'Change the addresses, users or certificates. A new address drops the saved password for the old address.',
        'wazuh.connection.saved': 'Connection saved.',
        'wazuh.todos.title': 'What you should do',
        'wazuh.todos.empty_ok': 'Nothing to do right now.',
        'wazuh.todos.empty_missing': 'Some data is missing right now, so there is no list.',
        'wazuh.todo.update_kernel': 'Update the kernel on {0} ({1} entries).',
        'wazuh.todo.update_kernel_how':
            'Install the updates, reboot, then remove unused old kernels. Keep one old kernel as a fallback and never remove the running one.',
        'wazuh.todo.update_kernel_detail': 'Running now: {0}.',
        'wazuh.todo.update_kernel_old': 'Old kernels that can go: {0}.',
        'wazuh.todo.update_kernel_newer': 'Newer kernel waiting for a restart: {0}.',
        'wazuh.todo.update_kernel_other': 'Different kernel series, check by hand: {0}.',
        'wazuh.todo.update_packages': 'Update {0} programs on {1}: {2}.',
        'wazuh.todo.update_packages_one': 'Update 1 program on {1}: {2}.',
        'wazuh.todo.check_finding': 'Check “{0}” on {1} ({2} times).',
        'wazuh.todo.agent_offline': '{0} has not reported for {1} days.',
        'wazuh.todo.agent_offline_one': '{0} has not reported for a day.',
        'wazuh.todo.config_checks': '{0} security settings on {1} are not optimal.',
        'wazuh.todo.config_checks_how': 'Not urgent. The details are shown with the device.',
        'wazuh.todo.update_agent': 'The agent on {0} is still version {1}.',
        'wazuh.todo.update_agent_how':
            'Update it when possible; on OPNsense wait for the plugin update.',
        'wazuh.todo.at_least': 'at least {0}',
        'wazuh.todo.view': 'View',
        'wazuh.vuln.title': 'Security holes',
        'wazuh.vuln.unavailable': 'Security-hole data is not available right now.',
        'wazuh.vuln.empty': 'No security holes are known right now.',
        'wazuh.vuln.empty_tasks': 'All known holes are accepted below.',
        'wazuh.vuln.total': '{0} holes in total, {1} tasks.',
        'wazuh.vuln.incomplete': 'The list may be incomplete.',
        'wazuh.vuln.unrated': 'Not rated',
        'wazuh.vuln.on_device': 'on {0}',
        'wazuh.vuln.and_more': 'and {0} more',
        'wazuh.vuln.fix_available': 'Update available: fixed in {0}.',
        'wazuh.vuln.fix_available_no_version': 'Update available.',
        'wazuh.vuln.no_fix': 'No fix yet.',
        'wazuh.vuln.fix_unknown': 'Fix unknown.',
        'wazuh.vuln.needs_pro': 'Needs Ubuntu Pro.',
        'wazuh.vuln.score': 'Score {0}',
        'wazuh.vuln.running_kernel': 'Running: {0}',
        'wazuh.vuln.unused_kernels': 'Not in use: {0}',
        'wazuh.vuln.kernel_remove': 'Remove old kernels on {0}',
        'wazuh.vuln.kernel_update': 'Update the kernel on {0} and restart',
        'wazuh.vuln.kernel_reboot': 'Restart {0} so the new kernel runs',
        'wazuh.vuln.step_remove_old': 'Remove old kernels: {0}',
        'wazuh.vuln.step_reboot_newer': 'Restart so the new kernel {0} runs',
        'wazuh.vuln.step_other_flavour': '{0} belongs to a different kernel series, check by hand',
        'wazuh.vuln.step_unknown_running': 'Running kernel unknown – check by hand before removing',
        'wazuh.vuln.step_restart_after_update': 'Restart after the update',
        'wazuh.vuln.hint_zypper': 'SUSE/openSUSE: use zypper – no command in this overview',
        'wazuh.vuln.under_evaluation': 'Still being evaluated',
        'wazuh.vuln.accept_risk': 'Accept risk',
        'wazuh.vuln.accept_title': 'Accept the risk?',
        'wazuh.vuln.accept_confirm': 'Accept risk',
        'wazuh.vuln.accept_intro': 'Accept the risk for “{0}” on {1}?',
        'wazuh.vuln.accept_consequence': 'The task then disappears from the list. The hole stays in Wazuh and is not fixed.',
        'wazuh.vuln.accept_new_cve': 'A new hole (CVE) for this program makes the task appear again.',
        'wazuh.vuln.accept_reason': 'Reason',
        'wazuh.vuln.accept_days': 'Valid for',
        'wazuh.vuln.days_30': '30 days',
        'wazuh.vuln.days_90': '90 days',
        'wazuh.vuln.days_180': '180 days',
        'wazuh.vuln.accept_saved': 'Risk accepted.',
        'wazuh.vuln.accept_failed': 'The risk could not be saved.',
        'wazuh.vuln.accept_remove': 'Remove acceptance',
        'wazuh.vuln.accept_remove_title': 'Remove acceptance?',
        'wazuh.vuln.accept_remove_confirm': 'Remove',
        'wazuh.vuln.accept_remove_intro': 'The task for “{0}” then appears in the list again.',
        'wazuh.vuln.accept_removed': 'Acceptance removed.',
        'wazuh.vuln.accepted_title': 'Accepted risks',
        'wazuh.vuln.accepted_until': 'valid until {0}',
        'wazuh.vuln.critical_accepted_title': 'Critical accepted risks (still visible)',
        'wazuh.vuln.completed_title': 'Done in the last 30 days',
        'wazuh.vuln.completed_on': 'done on {0}',
        'wazuh.vuln.copy': 'Copy',
        'wazuh.vuln.copy_failed': 'Could not copy.',
        'wazuh.vuln.no_command': 'No command for this device type.',
        'wazuh.vuln.previous': 'Previous',
        'wazuh.vuln.next': 'Next',
        'wazuh.vuln.page': 'Page {0} of {1}',
        'wazuh.groups.title': 'Findings of the last 7 days',
        'wazuh.groups.empty': 'No important findings in the last 7 days.',
        'wazuh.groups.show_all': 'Show all',
        'wazuh.groups.show_less': 'Show less',
        'wazuh.groups.count': '{0} times',
        'wazuh.groups.truncated': 'Not all findings are listed.',
        'wazuh.groups.is_normal': 'This is normal',
        'wazuh.groups.more_actions': 'More actions',
        'wazuh.groups.stop_recording': 'Stop recording in Wazuh',
        'wazuh.groups.stop_monitoring_folder': 'Stop monitoring this folder',
        'wazuh.groups.folder': 'Folder',
        'wazuh.groups.first_seen': 'First seen',
        'wazuh.groups.examples': 'Examples',
        'wazuh.groups.device': 'Device',
        'wazuh.context.loading': 'Loading details…',
        'wazuh.context.unavailable': 'Not available.',
        'wazuh.context.what_happened': 'What exactly happened',
        'wazuh.context.assessment': 'Assessment',
        'wazuh.context.assessment_harmless': 'Probably harmless',
        'wazuh.context.assessment_review': 'Please check',
        'wazuh.context.assessment_unclear': 'Not clear',
        'wazuh.context.assessment_docker_reason': 'Docker starts or stops a container. That is why this interface changed.',
        'wazuh.context.assessment_sniffer_reason': 'A program that reads network traffic was running. Check whether you started it.',
        'wazuh.context.assessment_physical_reason': 'This is a real network interface, not a Docker interface. Check who changed it.',
        'wazuh.context.assessment_unknown_reason': 'There is not enough information for a clear verdict.',
        'wazuh.context.assessment_vulnerability_reason': 'Wazuh compared the installed packages with a list of known vulnerabilities and found a match. This does not mean that someone exploited it.',
        'wazuh.context.assessment_note': 'This is only a hint. It does not change the level or any notification.',
        'wazuh.context.program': 'Program',
        'wazuh.context.program_from_system': 'from the related system entry',
        'wazuh.context.process_number': 'Process number',
        'wazuh.context.started_by': 'Started by',
        'wazuh.context.started_by_number': 'Started by process number {0}',
        'wazuh.context.user': 'User',
        'wazuh.context.interface': 'Network interface',
        'wazuh.context.file': 'File',
        'wazuh.context.address': 'Address',
        'wazuh.context.outcome': 'Result',
        'wazuh.context.action': 'Action',
        'wazuh.context.wazuh_says': 'What Wazuh writes',
        'wazuh.context.no_details': 'Wazuh recorded no further details for this occurrence.',
        'wazuh.context.how_often': 'How often',
        'wazuh.context.first_seen': 'First seen',
        'wazuh.context.last_seen': 'Last seen',
        'wazuh.context.chart_title': 'Findings over time',
        'wazuh.context.other_devices': 'Also on other devices',
        'wazuh.context.other_devices_none': 'Only on this device.',
        'wazuh.context.hidden_noise': '{0} equal findings were hidden as known noise.',
        'wazuh.context.hidden_noise_one': '1 equal finding was hidden as known noise.',
        'wazuh.context.hidden_noise_capped': 'At least {0} equal findings were hidden as known noise.',
        'wazuh.context.single_messages': 'Single messages',
        'wazuh.context.load_more': 'Load more',
        'wazuh.context.no_more': 'No more messages.',
        'wazuh.context.surrounding': 'What else was happening at the time',
        'wazuh.context.surrounding_none': 'Nothing else was recorded at that time.',
        'wazuh.context.logins': 'Logins at that time',
        'wazuh.context.logins_none': 'No logins at that time.',
        'wazuh.context.open_search': 'Open in search',
        'wazuh.context.open_device': 'Open device file',
        'wazuh.context.detail_loading': 'Loading the message…',
        'wazuh.context.detail_unavailable': 'This message is not available.',
        'wazuh.context.no_single': 'No messages in this range.',
        'wazuh.context.no_other': 'Not available for other devices.',
        'wazuh.context.outcome_success': 'successful',
        'wazuh.context.outcome_failure': 'failed',
        'wazuh.context.local': 'locally',
        'wazuh.device.tab_overview': 'Overview',
        'wazuh.device.tab_ports': 'Open ports',
        'wazuh.device.tab_logins': 'Logins',
        'wazuh.device.tab_users': 'Users',
        'wazuh.device.tab_software': 'Programs & services',
        'wazuh.device.tab_security': 'Security',
        'nav.wazuh_search': 'Search findings',
        'wazuh.search.link': 'Search all findings',
        'wazuh.search.title': 'Search all findings',
        'wazuh.search.subtitle': 'All findings in Wazuh, newest first. Filters for user, address and free text stay on this page and are not saved in the link.',
        'wazuh.search.desc': 'Use the filters to narrow the search. An address can be an exact address or a range such as 192.168.1.0/24. A file path matches by prefix.',
        'wazuh.search.agent': 'Device',
        'wazuh.search.agent_all': 'All devices',
        'wazuh.search.range': 'Time range',
        'wazuh.search.range_1h': 'Last hour',
        'wazuh.search.range_24h': 'Last 24 hours',
        'wazuh.search.range_7d': 'Last 7 days',
        'wazuh.search.range_30d': 'Last 30 days',
        'wazuh.search.range_custom': 'Own range',
        'wazuh.search.from': 'From',
        'wazuh.search.to': 'To',
        'wazuh.search.range_hint': 'Own ranges go up to 90 days.',
        'wazuh.search.level': 'Level',
        'wazuh.search.level_all': 'All levels',
        'wazuh.search.integration': 'Integration',
        'wazuh.search.rule_title': 'Rule title',
        'wazuh.search.user': 'User',
        'wazuh.search.user_hint': 'Not saved in the link (privacy).',
        'wazuh.search.ip': 'Address',
        'wazuh.search.ip_source': 'Source address',
        'wazuh.search.ip_destination': 'Destination address',
        'wazuh.search.ip_hint': 'Exact address or range, for example 192.168.1.0/24.',
        'wazuh.search.file_path': 'File path',
        'wazuh.search.process': 'Program',
        'wazuh.search.text': 'Free text',
        'wazuh.search.text_hint': 'Searches titles, reasons, users, programs and file paths. Up to 5 words, each at least 3 characters, within 7 days.',
        'wazuh.search.text_too_short': 'Each word in the free text needs at least 3 characters.',
        'wazuh.search.text_range_too_large': 'Free text search only works within 7 days. Choose a shorter time range.',
        'wazuh.search.apply': 'Search',
        'wazuh.search.reset': 'Reset',
        'wazuh.search.export': 'Export as CSV',
        'wazuh.search.export_note': 'Exports the current filter, up to 5,000 rows.',
        'wazuh.search.results': '{0} findings',
        'wazuh.search.over_total': 'over {0} findings',
        'wazuh.search.empty': 'No findings for this filter.',
        'wazuh.search.load_failed': 'The search could not be loaded.',
        'wazuh.search.invalid': 'The filter is not valid. Check the address and the time range.',
        'wazuh.search.prev': 'Previous',
        'wazuh.search.next': 'Next',
        'wazuh.search.chart_title': 'Findings over time',
        'wazuh.search.chart_unavailable': 'The chart is not available.',
        'wazuh.search.detail': 'Details',
        'wazuh.search.detail_original': 'Original log line',
        'wazuh.search.detail_fields': 'All fields',
        'wazuh.search.detail_wazuh_says': 'What Wazuh says about this',
        'wazuh.search.detail_no_fields': 'No fields available.',
        'wazuh.search.close': 'Close',
        'wazuh.search.back': 'Back to results',
        'wazuh.search.to_wazuh': 'Back to Wazuh',
        'wazuh.search.detail_load_failed': 'This finding could not be loaded.',
        'wazuh.search.more_filters': 'More filters',
        'wazuh.search.fewer_filters': 'Fewer filters',
        'wazuh.search.not_found': 'This finding is no longer available.',
        'wazuh.device.tab_processes': 'Running programs',
        'wazuh.device.tab_network': 'Network',
        'wazuh.device.tab_extensions': 'Browser extensions',
        'wazuh.device.tab_files': 'Files',
        'wazuh.device.tab_hotfixes': 'Windows updates',
        'wazuh.device.processes_empty': 'No programs running.',
        'wazuh.device.processes_masked': 'Passwords and keys in command lines are hidden.',
        'wazuh.device.processes_col_name': 'Program',
        'wazuh.device.processes_col_pid': 'PID',
        'wazuh.device.processes_col_parent': 'Parent PID',
        'wazuh.device.processes_col_command': 'Command line',
        'wazuh.device.processes_col_start': 'Started',
        'wazuh.device.network_empty': 'No network interfaces.',
        'wazuh.device.network_docker': '{0} Docker interfaces',
        'wazuh.device.network_col_name': 'Interface',
        'wazuh.device.network_col_state': 'State',
        'wazuh.device.network_col_type': 'Type',
        'wazuh.device.network_col_mtu': 'MTU',
        'wazuh.device.network_col_mac': 'MAC',
        'wazuh.device.network_col_ip': 'Address',
        'wazuh.device.network_col_netmask': 'Netmask',
        'wazuh.device.network_col_ingress': 'In',
        'wazuh.device.network_col_egress': 'Out',
        'wazuh.device.network_col_errors': 'Errors',
        'wazuh.device.network_col_drops': 'Dropped',
        'wazuh.device.extensions_empty': 'No browser extensions.',
        'wazuh.device.extensions_not_store': 'Not from the store',
        'wazuh.device.extensions_enabled': 'Enabled',
        'wazuh.device.extensions_disabled': 'Disabled',
        'wazuh.device.extensions_permissions': 'Permissions',
        'wazuh.device.extensions_col_browser': 'Browser',
        'wazuh.device.extensions_col_name': 'Extension',
        'wazuh.device.extensions_col_version': 'Version',
        'wazuh.device.hotfixes_empty': 'No Windows updates recorded.',
        'wazuh.device.hotfixes_windows_only': 'This only applies to Windows devices.',
        'wazuh.device.files_empty': 'No files for this prefix.',
        'wazuh.device.files_prefix': 'File path prefix',
        'wazuh.device.files_prefix_hint': 'Only files whose path starts with this text are shown, for example /etc/ssh.',
        'wazuh.device.files_col_path': 'Path',
        'wazuh.device.files_col_size': 'Size',
        'wazuh.device.files_col_owner': 'Owner',
        'wazuh.device.files_col_permissions': 'Permissions',
        'wazuh.device.files_col_mtime': 'Last changed',
        'wazuh.device.files_col_hash': 'Hash (SHA-256)',
        'wazuh.device.files_history': 'History of this file',
        'wazuh.device.files_history_empty': 'No changes recorded for this file.',
        'wazuh.device.files_history_unknown_actor': 'Wazuh did not record who did this.',
        'wazuh.device.files_history_show': 'Show history',
        'wazuh.device.files_history_action': 'Change',
        'wazuh.device.files_history_reason': 'What changed',
        'wazuh.device.files_history_user': 'User',
        'wazuh.device.files_history_process': 'Program',
        'wazuh.device.prev': 'Previous',
        'wazuh.device.next': 'Next',
        'wazuh.device.page': 'Page {0} of {1}',
        'wazuh.device.list_empty': 'Nothing here yet.',
        'wazuh.device.search_placeholder_extra': 'Search',
        'wazuh.device.learning': 'Learning phase: Wazuh is still collecting the first data. Changes are only reported after 24 hours.',
        'wazuh.device.no_inventory': 'No inventory data yet for this device. Check whether the agent is installed and running.',
        'wazuh.device.no_inventory_old': 'This agent is too old for Wazuh 5. Update the agent to see the device file.',
        'wazuh.device.section_error': 'This section could not be loaded.',
        'wazuh.device.hostname': 'Name',
        'wazuh.device.os': 'Operating system',
        'wazuh.device.kernel': 'Kernel',
        'wazuh.device.architecture': 'Architecture',
        'wazuh.device.memory': 'Memory used',
        'wazuh.device.memory_of': '{0} of {1}',
        'wazuh.device.cpu': 'Processor',
        'wazuh.device.cores': '{0} cores',
        'wazuh.device.recent_changes': 'Recent changes',
        'wazuh.device.no_changes': 'No changes yet.',
        'wazuh.device.ports_network': 'Reachable from the network',
        'wazuh.device.ports_local': 'Only on this device itself',
        'wazuh.device.ports_dynamic': 'Temporary ports',
        'wazuh.device.ports_dynamic_note': 'Temporary ports appear and disappear again. They are usually harmless.',
        'wazuh.device.ports_db_note': 'A database or file share is reachable from the network. This should only be reachable if you really need it.',
        'wazuh.device.ports_empty': 'No open ports.',
        'wazuh.device.port_sensitive': 'Sensitive',
        'wazuh.device.ports_col_port': 'Port',
        'wazuh.device.ports_col_service': 'Service',
        'wazuh.device.ports_col_process': 'Process',
        'wazuh.device.port.514': 'syslog (log messages)',
        'wazuh.device.port.5433': 'PostgreSQL database',
        'wazuh.device.port.9001': 'Admin service (e.g. MinIO or Portainer)',
        'wazuh.device.logins_empty': 'No logins in the last 7 days.',
        'wazuh.device.logins_local': 'On the device itself',
        'wazuh.device.logins_success': 'Success',
        'wazuh.device.logins_failure': 'Failed',
        'wazuh.device.logins_from': 'From',
        'wazuh.device.logins_count': '{0} times',
        'wazuh.device.logins_last': 'Last time',
        'wazuh.device.users_empty': 'No users recorded.',
        'wazuh.device.users_admin': 'Admin',
        'wazuh.device.users_hidden': 'Hidden',
        'wazuh.device.users_system': 'System accounts',
        'wazuh.device.users_system_count': '{0} system accounts',
        'wazuh.device.users_shell': 'Shell',
        'wazuh.device.users_id': 'ID',
        'wazuh.device.users_last_login': 'Last login',
        'wazuh.device.software_title': 'Programs',
        'wazuh.device.services_title': 'Services',
        'wazuh.device.search_placeholder': 'Search programs and services',
        'wazuh.device.search_empty': 'Nothing found for this search.',
        'wazuh.device.search_loading': 'Searching…',
        'wazuh.device.service_running': 'Running',
        'wazuh.device.service_stopped': 'Stopped',
        'wazuh.device.service_failed': 'Failed',
        'wazuh.device.service_other': 'Other',
        'wazuh.device.service_enabled': 'Starts automatically',
        'wazuh.device.service_disabled': 'Does not start automatically',
        'wazuh.device.summary_running': '{0} running',
        'wazuh.device.summary_failed': '{0} failed',
        'wazuh.device.summary_enabled': '{0} start automatically',
        'wazuh.device.software_count': '{0} programs installed',
        'wazuh.device.software_count_one': '1 program installed',
        'wazuh.device.software_recent': 'Recent software changes',
        'wazuh.device.change.port_opened': 'Port {0} opened',
        'wazuh.device.change.port_closed': 'Port {0} closed',
        'wazuh.device.change.user_added': 'New user {0}',
        'wazuh.device.change.user_removed': 'User {0} removed',
        'wazuh.device.change.user_became_admin': 'User {0} became an admin',
        'wazuh.device.change.software_added': 'Program {0} installed',
        'wazuh.device.change.software_removed': 'Program {0} removed',
        'wazuh.device.change.software_updated': 'Program {0} updated',
        'wazuh.device.change.service_added': 'Service {0} added',
        'wazuh.device.change.service_failed': 'Service {0} failed',
        'wazuh.mute.title': 'Mark as normal?',
        'wazuh.mute.intro': 'Hide: {0}, rule “{1}”.',
        'wazuh.mute.scope_folder': 'Only this folder: {0}',
        'wazuh.mute.scope_below': 'Everything below this folder: {0}',
        'wazuh.mute.scope_rule': 'The whole rule on this device.',
        'wazuh.mute.critical_note': 'Critical findings are always shown.',
        'wazuh.mute.undo_note': 'You can undo this later.',
        'wazuh.mute.confirm': 'Mark as normal',
        'wazuh.mute.saved': 'Marked as normal.',
        'wazuh.mute.failed': 'Could not be saved.',
        'wazuh.noise.title': 'Known side effects ({0})',
        'wazuh.noise.intro':
            'Very likely harmless. Still take a look if you do not recognise something.',
        'wazuh.noise.docker_firewall':
            'Docker changes its own firewall rules when containers start or stop. That is expected.',
        'wazuh.noise.docker_network':
            'Docker creates virtual network cards (veth) for containers, which changes the network state.',
        'wazuh.noise.docker_files':
            'Docker constantly writes files in its own directories (overlay2, containers, network database).',
        'wazuh.noise.database_files':
            'Databases write log and journal files such as -wal, -shm, -journal or pg_wal.',
        'wazuh.noise.efi_rootcheck':
            'The rootkit check reports hidden files in the EFI directory. On this device that is verified and a known false-positive pattern.',
        'wazuh.noise.file_tip': 'Tip: exclude the data folder from file monitoring in the agent.',
        'wazuh.noise.count': '{0} findings',
        'wazuh.exception.title': 'Stop recording in Wazuh?',
        'wazuh.exception.intro': 'Matching events are then not stored and not analysed in Wazuh.',
        'wazuh.exception.count_24h': '{0} matching findings in the last 24 hours.',
        'wazuh.exception.other_rules': 'The same conditions also cover these rules:',
        'wazuh.exception.other_rules_none': 'No other rule is covered.',
        'wazuh.exception.other_rule': '{0} ({1} times)',
        'wazuh.exception.only_program': 'Only for this program: {0}',
        'wazuh.exception.only_user': 'Only for this user: {0}',
        'wazuh.exception.warning':
            'These events are then missing in Wazuh too. You can undo this later.',
        'wazuh.exception.covers_important':
            'Warning: these conditions also cover high or critical findings.',
        'wazuh.exception.confirm': 'Stop recording',
        'wazuh.exception.saved': 'Exception saved in Wazuh.',
        'wazuh.exception.failed': 'Could not be saved.',
        'wazuh.exception.loading': 'Checking…',
        'wazuh.ignore_folder.title': 'Stop monitoring this folder?',
        'wazuh.ignore_folder.intro': 'Choose the folder that should no longer be monitored:',
        'wazuh.ignore_folder.warning':
            'Changes there are then not noticed - also by an attacker. Findings already collected stay visible.',
        'wazuh.ignore_folder.confirm': 'Stop monitoring',
        'wazuh.ignore_folder.saved': 'Folder will no longer be monitored.',
        'wazuh.ignore_folder.failed': 'Could not be saved.',
        'wazuh.exceptions.title': 'Stopped in Wazuh by you ({0})',
        'wazuh.exceptions.record_again': 'Record again',
        'wazuh.exceptions.removed': 'Recording again.',
        'wazuh.exceptions.failed': 'Could not be changed.',
        'wazuh.exceptions.since': 'since {0}',
        'wazuh.mutes.title': 'Marked as normal by you ({0})',
        'wazuh.mutes.since': 'since {0}',
        'wazuh.mutes.show_again': 'Show again',
        'wazuh.mutes.removed': 'Shown again.',
        'wazuh.mutes.failed': 'Could not be changed.',
        'wazuh.mutes.whole_rule': 'whole rule',
        'wazuh.overview.more_checks': '… and {0} more',
        'wazuh.technique.T1110.title': 'Many wrong passwords in a short time. This could be someone guessing passwords.',
        'wazuh.technique.T1110.action': 'Check the account and the source, then set a strong password and turn on lockout.',
        'wazuh.technique.T1078.title': 'Someone logged in with a normal account. This could be the owner, or an attacker with stolen passwords.',
        'wazuh.technique.T1078.action': 'Check with the person whether the login was intended. Change the password if not.',
        'wazuh.technique.T1059.title': 'A program ran commands in a shell. This could be normal software or an attacker.',
        'wazuh.technique.T1059.action': 'Check which program started it and whether you installed it.',
        'wazuh.technique.T1053.title': 'A scheduled task was created or changed. This could be an update job or malware that restarts itself.',
        'wazuh.technique.T1053.action': 'Check the task and its command. Remove it if you do not know it.',
        'wazuh.technique.T1543.title': 'A new service or system process was set up. This could be a normal program or something that starts secretly.',
        'wazuh.technique.T1543.action': 'Check the service, its program file and who created it.',
        'wazuh.technique.T1136.title': 'A new user account was created. This could be an administrator or an attacker building a back door.',
        'wazuh.technique.T1136.action': 'Check whether the account is needed. Disable it if not.',
        'wazuh.technique.T1098.title': 'An account was changed, for example a new key or a new group. This could be normal administration.',
        'wazuh.technique.T1098.action': 'Check who changed it and whether the change was announced.',
        'wazuh.technique.T1548.title': 'A program tried to get more rights than usual. This could be an installer or an attacker.',
        'wazuh.technique.T1548.action': 'Check the program and stop it if you do not know it.',
        'wazuh.technique.T1562.title': 'Security protection may have been weakened or turned off. This could be an attacker covering their tracks.',
        'wazuh.technique.T1562.action': 'Check the security settings and turn the protection back on.',
        'wazuh.technique.T1070.title': 'Log files or other traces were removed. This could be clean-up, or an attacker hiding something.',
        'wazuh.technique.T1070.action': 'Check who deleted them and look at the remaining logs.',
        'wazuh.technique.T1486.title': 'Files were encrypted. This could be ransomware.',
        'wazuh.technique.T1486.action': 'Disconnect the device from the network, do not pay, and restore from a backup.',
        'wazuh.technique.T1190.title': 'Someone tried to attack a program that is reachable from the network. This could be an automated scan.',
        'wazuh.technique.T1190.action': 'Check the program version, install updates and close unused ports.',
        'wazuh.technique.T1105.title': 'A program was downloaded from the internet. This could be an update or an attacker tool.',
        'wazuh.technique.T1105.action': 'Check where it came from and what it does.',
        'wazuh.technique.T1021.title': 'A remote login to another computer happened. This could be administration or lateral movement.',
        'wazuh.technique.T1021.action': 'Check who logged in and from which device.',
        'wazuh.technique.T1204.title': 'A user opened or started something. This could be a normal program or a trap.',
        'wazuh.technique.T1204.action': 'Ask the person what they opened and check the file.',
        'wazuh.technique.T1566.title': 'A suspicious message may have arrived, for example a phishing mail. This could be a trap.',
        'wazuh.technique.T1566.action': 'Do not click the link. Check the sender and report the message.',
        'wazuh.technique.T1686.title': 'A firewall rule was changed.',
        'wazuh.technique.T1686.action': 'Check which rule changed and whether you did it.',
        'wazuh.technique.T1565.title': 'A file was changed.',
        'wazuh.technique.T1565.action': 'Check whether the change came from you or from an update.',
        'wazuh.technique.T1036.title': 'A new file hides behind an inconspicuous name.',
        'wazuh.technique.T1036.action': 'Check the path and content of the file. Delete it if you do not know it.',
        'wazuh.technique.T1485.title': 'A file was deleted.',
        'wazuh.technique.T1485.action': 'Check whether you or an update deleted it. Important files can be restored from a backup.',
        'wazuh.technique.T1040.title': 'A network card captures all traffic.',
        'wazuh.technique.T1040.action': 'Check whether an analysis tool is running. If not, something may be capturing secretly.',
        'wazuh.technique.T1222.title': 'File permissions were changed.',
        'wazuh.technique.T1222.action': 'Check who changed the permissions and whether the file is too open now.',
        'wazuh.technique.T1014.title': 'Hidden files can point to a rootkit.',
        'wazuh.technique.T1014.action': 'Check the folder and scan the device. This is not proof of a rootkit.',
        'wazuh.generic.critical.title': 'This is a critical finding. It could be an attack, but it can also be a serious mistake.',
        'wazuh.generic.critical.action': 'Check the device and the original message now. If you are unsure, disconnect it from the network.',
        'wazuh.generic.high.title': 'This is a serious finding. Check whether it is expected.',
        'wazuh.generic.high.action': 'Look at the device and the original message. Ask the person who uses it.',
        'wazuh.generic.medium.title': 'This is a medium finding. It is worth a look.',
        'wazuh.generic.medium.action': 'Check whether the program or the change is known to you.',
        'wazuh.generic.low.title': 'This is a low finding. It is often harmless.',
        'wazuh.generic.low.action': 'No rush. Look at it when you have time.',
        'wazuh.generic.info.title': 'This is information only.',
        'wazuh.generic.info.action': 'Nothing to do.',
        'wazuh.generic.informational.title': 'This is information only.',
        'wazuh.generic.informational.action': 'Nothing to do.',
        'wazuh.vulnerability_finding.title': 'An installed package has a known vulnerability. This is not a sign of an attack.',
        'wazuh.vulnerability_finding.action': 'Check the "Vulnerabilities" card to see whether an update is available. Some vulnerabilities have no update yet.',
        'devices.col_wazuh': 'Protection',
        'devices.private_mac': 'Private MAC',
        'devices.wazuh_display_only': 'Display only. Wazuh never blocks anything.',
    },
    de: {
        'app.title': 'UnifiedDNS',
        'overview.title': 'Übersicht',
        'nav.overview': 'Übersicht',
        'nav.group_overview': 'Übersicht',
        'nav.group_security': 'Sicherheit',
        'nav.group_dns': 'DNS',
        'nav.group_network': 'Netzwerk & Analyse',
        'nav.group_system': 'System',
        'nav.live_stream': 'Live Stream',
        'nav.cache': 'Cache-Analyse',
        'nav.topology': 'Topologie',
        'nav.cloudflare': 'Cloudflare',
        'nav.search': 'Schnellsuche',
        'nav.search_title': 'Schnellsuche',
        'nav.search_no_results': 'Keine Seiten gefunden',
        'nav.open_menu': 'Menü öffnen',
        'nav.close_menu': 'Menü schließen',
        'nav.search_placeholder': 'Seiten suchen...',
        'nav.main_menu': 'Hauptmenü',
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
        'settings.subtitle': 'Verwalte globale Konfigurationen und Integrationen.',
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
        'settings.export_desc': 'Lade ein Backup der AdGuard- und Technitium-Konfigurationen herunter.',
        'settings.download_backup': 'Backup herunterladen',
        'settings.import_config': 'Konfiguration importieren',
        'settings.import_desc': 'Stelle die Konfiguration aus einer vorherigen Backup-Datei wieder her.',
        'settings.warning': 'Warnung: Dies überschreibt die aktuellen Einstellungen und startet die Dienste neu.',
        'settings.select_file': 'Backup-Datei auswählen',
        'settings.opnsense_title': 'OPNsense DHCP-Erkennung',
        'settings.opnsense_hint': 'Liest Leases und die ARP-Tabelle direkt aus OPNsense. Die Zugangsdaten bleiben auf dem Server.',
        'settings.opnsense_url': 'OPNsense-URL',
        'settings.opnsense_url_placeholder': 'https://192.168.1.1',
        'settings.opnsense_backend': 'DHCP-Backend',
        'settings.opnsense_backend_kea': 'Kea DHCP (modern)',
        'settings.opnsense_backend_dnsmasq': 'Dnsmasq (Legacy/klein)',
        'settings.opnsense_skip_ssl': 'SSL-Prüfung überspringen (selbstsignierte Zertifikate)',
        'settings.opnsense_api_key': 'API-Schlüssel',
        'settings.opnsense_api_secret': 'API-Geheimnis',
        'settings.opnsense_secret_saved': 'gespeichert',
        'settings.opnsense_alias': 'Block-Alias',
        'settings.opnsense_alias_placeholder': 'z. B. DASHBOARD_BLOCKED',
        'settings.opnsense_alias_hint': 'Optional: Name eines OPNsense-Alias, in den Gerätesperren Adressen eintragen dürfen. Das Dashboard legt weder den Alias noch eine Firewall-Regel an – beides vorher von Hand erstellen. Leer lassen, um Internetsperren abzuschalten.',
        'settings.opnsense_attacker_alias': 'Angreifer-Alias',
        'settings.opnsense_attacker_alias_placeholder': 'z. B. DASHBOARD_ATTACKER',
        'settings.opnsense_attacker_alias_hint': 'Optional: Name eines OPNsense-Alias für fremde Adressen aus IDS-Vorfällen. Er darf nicht gleich dem Sperr-Alias sein. Das Dashboard legt weder den Alias noch eine Firewall-Regel an – beides vorher von Hand erstellen. Leer lassen, um Sperren fremder Adressen abzuschalten.',
        'settings.opnsense_test': 'Verbindung testen',
        'settings.opnsense_testing': 'Wird getestet...',
        'settings.opnsense_test_success': 'Erfolg! {0} Leases gefunden.',
        'settings.opnsense_test_failed': 'Test fehlgeschlagen: {0}',
        'settings.opnsense_save': 'OPNsense-Konfiguration speichern',
        'settings.opnsense_saving': 'Wird gespeichert...',
        'settings.opnsense_saved': 'OPNsense-Konfiguration auf dem Server gespeichert.',
        'settings.opnsense_save_failed': 'Die OPNsense-Konfiguration konnte nicht gespeichert werden.',
        'settings.opnsense_loading': 'OPNsense-Einstellungen werden geladen...',
        'settings.opnsense_load_failed': 'Die OPNsense-Einstellungen konnten nicht geladen werden.',
        'settings.opnsense_note': 'Die Zugangsdaten liegen auf dem Server (/app/config_mount/opnsense.json) und werden nie an den Browser gesendet.',
        'settings.opnsense_error.invalid_url': 'Die URL muss eine gültige http(s)-URL ohne Zugangsdaten sein.',
        'settings.opnsense_error.invalid_backend': 'Wähle Kea oder Dnsmasq als DHCP-Backend.',
        'settings.opnsense_error.invalid_alias': 'Der Alias muss mit einem Buchstaben beginnen und darf nur Buchstaben, Ziffern und _ enthalten (max. 32 Zeichen).',
        'settings.opnsense_error.alias_conflict': 'Der Angreifer-Alias muss sich vom Sperr-Alias unterscheiden.',
        'settings.opnsense_error.opnsense_not_configured': 'OPNsense ist noch nicht eingerichtet, oder die gespeicherten Zugangsdaten gehören nicht zu dieser URL.',
        'settings.opnsense_error.opnsense_unreachable': 'OPNsense war nicht erreichbar oder hat die Anfrage abgelehnt.',
        // Dashboard
        'dashboard.title': 'Netzwerk-Übersicht',
        'dashboard.subtitle': 'Echtzeit-Status deiner DNS-Infrastruktur.',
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
        'dashboard.status_card_title': 'Ist alles in Ordnung?',
        'dashboard.status_all_ok': 'Alles sieht gut aus.',
        'dashboard.status_problems': '{0} Dinge brauchen Aufmerksamkeit',
        'dashboard.status_problems_one': '1 Ding braucht Aufmerksamkeit',
        'dashboard.status_unknown': 'Einige Quellen konnten nicht geprüft werden.',
        'dashboard.status_unknown_one': 'Eine Quelle konnte nicht geprüft werden.',
        'dashboard.status_details': 'Details',
        'dashboard.status_problem_label': 'Problem',
        'dashboard.status_unknown_label': 'Nicht prüfbar',
        'dashboard.status_adguard': 'AdGuard konnte nicht geprüft werden',
        'dashboard.status_adguard_down': 'AdGuard antwortet nicht',
        'dashboard.status_technitium_down': 'Technitium antwortet nicht',
        'dashboard.status_no_urgent': 'Keine dringenden Probleme.',
        'dashboard.status_ok_label': 'in Ordnung',
        'dashboard.status_all_good': 'Alles gut',
        'dashboard.status_notice_label': 'Hinweis',
        'dashboard.status_open_medium_incidents': '{0} offene Vorfälle mittlerer Stufe',
        'dashboard.status_open_medium_incidents_one': '1 offener Vorfall mittlerer Stufe',
        'dashboard.status_wazuh_devices': '{0} Geräte brauchen deine Hilfe (Wazuh)',
        'dashboard.status_wazuh_devices_one': '1 Gerät braucht deine Hilfe (Wazuh)',
        'dashboard.status_protection_off': 'Schutz ist deaktiviert',
        'dashboard.status_technitium': 'Technitium konnte nicht geprüft werden',
        'dashboard.status_open_incidents': '{0} offene schwere Vorfälle',
        'dashboard.status_open_incidents_one': '1 offener schwerer Vorfall',
        'dashboard.status_new_devices': '{0} neue Geräte',
        'dashboard.status_new_devices_one': '1 neues Gerät',
        'dashboard.status_wazuh': 'Wazuh konnte nicht geprüft werden',
        'dashboard.status_wazuh_down': 'Wazuh ist nicht erreichbar',
        'dashboard.chart_summary': 'DNS-Traffic: {0} Anfragen über {1} Stunden, Spitzenwert {2} Anfragen.',
        'dashboard.not_checkable': 'Nicht prüfbar',
        // Filtering
        'filtering.title': 'Filterung & Zugriffskontrolle',
        'filtering.subtitle': 'Verwalte globale Listen, Client-Regeln und DNS-Weiterleitung.',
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
        'filtering.upload_csv_desc': 'Lade eine CSV-Datei mit Filterlisten hoch. Spalten: enabled,url,name,id',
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
        'filtering.new_client_desc': 'Dieses Gerät wurde im Netzwerk erkannt, ist aber noch kein Client. Erstelle einen Eintrag, um Regeln festzulegen.',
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
        'filtering.select_client_msg': 'Wähle einen Client, um dessen Regeln zu verwalten.',
        'filtering.temporarily_disable': 'Vorübergehend deaktivieren für:',
        'filtering.stay_off': 'Aus bleiben',
        'filtering.protection_paused': 'Schutz pausiert:',
        'filtering.enable_now': 'Jetzt aktivieren',
        'filtering.configured_clients': 'Konfigurierte Clients',
        'filtering.recognized_devices': 'Erkannte Geräte (Neu erstellen)',
        'filtering.no_clients_found': 'Keine Clients oder Geräte gefunden',
        'filtering.suggested': 'Empfohlen',
        'filtering.optional': 'Optional',
        'filtering.failed_pause_timer': 'Pause-Timer konnte nicht gesetzt werden. Bitte versuche es erneut.',
        'filtering.failed_update_protection': 'Schutzeinstellung konnte nicht aktualisiert werden:',
        'filtering.action_failed': 'Aktion fehlgeschlagen:',

        // Forwarding
        'forwarding.title': 'Weiterleitung & Upstreams',
        'forwarding.subtitle': 'Verwalte globale AdGuard Upstream-Server und Zonen.',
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
        'services.subtitle': 'Blockiere beliebte Anwendungen und konfiguriere Pausenzeiten.',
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
        'dhcp.subtitle': 'Verwalte Netzwerkadresszuweisungen und Leases.',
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
        'dhcp.delete_scope_confirm': 'Willst du den Bereich "{0}" wirklich löschen?',
        'dhcp.delete_lease_confirm': 'Statische Lease für {0} entfernen?',
        'dhcp.offer_delay': 'Angebotsverzögerung (ms)',
        'dhcp.custom_dns': 'Benutzerdefinierte DNS-Server-IPs',
        'dhcp.create_first_scope': 'Ersten Bereich erstellen',
        'dhcp.create_first_scope_desc': 'Definiere einen Subnetzbereich, um IP-Adressen bereitzustellen.',
        'dhcp.adguard_status': 'AdGuard DHCP Status',
        'dhcp.server_disabled': 'Server ist deaktiviert',
        'dhcp.enable_dhcp_desc': 'Der DHCP-Server muss aktiviert sein, damit AdGuard deine Netzwerkadressen verwalten kann.',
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
        'clients.subtitle': 'Konfiguriere DNS-Richtlinien und Schutzeinstellungen pro Gerät.',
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
        'clients.create_first': 'Bitte erstelle zuerst den Client, um spezifische Regeln hinzuzufügen.',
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
        'logs.clear_confirm': 'Bist du sicher, dass du das Abfrageprotokoll löschen möchtest?',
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
        'logs.no_logs': 'Keine Protokolle gefunden, die deinen Kriterien entsprechen.',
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
        'zones.subtitle': 'Verwalte DNS-Zonen und Active Directory-Domain-Weiterleitungen.',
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
        'zones.no_zones_match': 'Keine Zonen entsprechen deiner Suche.',
        'zones.no_zones_configured': 'Keine Zonen konfiguriert. Klicke auf "Zone hinzufügen", um zu beginnen.',
        'zones.loading': 'Lade Zonen...',
        'zones.technitium_error': 'Technitium-Zonen konnten nicht geladen werden.',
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
        'zones.manual_records_desc': 'Du kannst A-, CNAME- und TXT-Einträge manuell hinzufügen.',
        'zones.forwarding_notice': 'AdGuard leitet {0} an Technitium weiter.',
        'zones.creating': 'Erstelle...',
        'zones.add_ad_domain': 'AD Domain hinzufügen',
        'zones.create_zone': 'Zone erstellen',
        'zones.cache_cleared': 'DNS-Cache erfolgreich gelöscht!',
        'zones.cache_clear_error': 'Fehler beim Löschen des Caches',
        'zones.cache_clear_confirm': 'Bist du sicher, dass du den AdGuard DNS-Cache leeren möchtest? Dies kann bei DNS-Problemen helfen, aber anfängliche Abfragen vorübergehend verlangsamen.',
        'zones.enter_dc_ip': 'Bitte gib mindestens eine Domain-Controller-IP ein',
        'zones.enter_forwarder_ip': 'Bitte gib eine Forwarder-IP für die bedingte Weiterleitungszone ein',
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
        'profiles.create_first': 'Erstelle dein erstes Profil, um zu starten.',
        'profiles.delete_confirm': 'Willst du das Profil "{0}" wirklich löschen?',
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
        'login.locked': 'Zu viele Fehlversuche. Bitte warte ein paar Minuten und versuche es erneut.',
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
        'cloudflare.time_days_ago_one': 'vor 1 Tag',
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
                'notifications.weekly_report.title': 'Wochenbericht',
        'notifications.weekly_report.desc': 'Ein kurzer Überblick einmal pro Woche, über die Kanäle oben. Standard: aus.',
        'notifications.weekly_report.enabled': 'Wochenbericht senden',
        'notifications.weekly_report.enabled_desc': 'Nur wenn Benachrichtigungen an sind und ein Kanal aktiviert ist.',
        'notifications.weekly_report.weekday': 'Wochentag',
        'notifications.weekly_report.weekday_0': 'Sonntag',
        'notifications.weekly_report.weekday_1': 'Montag',
        'notifications.weekly_report.weekday_2': 'Dienstag',
        'notifications.weekly_report.weekday_3': 'Mittwoch',
        'notifications.weekly_report.weekday_4': 'Donnerstag',
        'notifications.weekly_report.weekday_5': 'Freitag',
        'notifications.weekly_report.weekday_6': 'Samstag',
        'notifications.weekly_report.hour': 'Uhrzeit',
        'notifications.weekly_report.hour_desc': 'Uhrzeit im Tag, 0-23, in Europa/Berlin-Zeit.',
        'notifications.weekly_report.timezone': 'Zeitzone: Europa/Berlin.',
        'notifications.weekly_report.save': 'Wochenbericht speichern',
        'notifications.weekly_report.saving': 'Speichern…',
        'notifications.weekly_report.saved': 'Wochenbericht gespeichert.',
        'notifications.weekly_report.save_failed': 'Die Wochenbericht-Einstellungen konnten nicht gespeichert werden.',
        'notifications.weekly_report.preview': 'Vorschau',
        'notifications.weekly_report.previewing': 'Vorschau wird geladen…',
        'notifications.weekly_report.preview_failed': 'Die Vorschau konnte nicht geladen werden.',
        'notifications.weekly_report.send_now': 'Jetzt senden',
        'notifications.weekly_report.sending': 'Wird gesendet…',
        'notifications.weekly_report.sent': 'Wochenbericht gesendet.',
        'notifications.weekly_report.send_failed': 'Der Wochenbericht konnte nicht gesendet werden.',
        'notifications.weekly_report.last_sent': 'Zuletzt gesendet für die Woche {0}.',
        'notifications.weekly_report.never_sent': 'Noch nicht gesendet.',
        'notifications.weekly_report.no_channels': 'Kein Kanal ist aktiv, es kann also nichts gesendet werden.',
'notifications.error.invalid_ntfy_url': 'Die ntfy-Server-URL muss eine gültige http(s)-URL ohne Zugangsdaten sein.',
        'notifications.error.invalid_ntfy_topic': 'Das ntfy-Topic darf nur Buchstaben, Ziffern, - und _ enthalten (1–64 Zeichen).',
        'notifications.error.invalid_telegram_token': 'Der Bot-Token ist ungültig. Er hat die Form 123456789:AA…',
        'notifications.error.invalid_telegram_chat': 'Die Chat-ID muss eine Zahl oder @kanalname sein.',
        'notifications.error.invalid_webhook_url': 'Die Webhook-URL muss eine gültige http(s)-URL ohne Zugangsdaten sein.',
        'notifications.error.invalid_hours': 'Die Pausenzeit muss zwischen 1 und 72 Stunden liegen.',
        'notifications.error.no_channel': 'Aktiviere mindestens einen Kanal, bevor du Benachrichtigungen einschaltest.',
        'notifications.event_security_incident': 'Sicherheitsvorfälle',
        'notifications.event_security_incident_desc':
            'Malware, DNS-Umgehung, Tunnel und weitere Funde des Sicherheitsmonitors.',
        'nav.security': 'Sicherheit',
        'nav.devices': 'Geräte',
        'nav.exposure': 'Netzprüfung',
        'nav.sensors': 'Fallen & Protokolle',
        'exposure.port.21': 'FTP (Dateiübertragung)',
        'exposure.port.22': 'SSH (Fernwartung)',
        'exposure.port.23': 'Telnet (unverschlüsselte Fernwartung)',
        'exposure.port.25': 'SMTP (E-Mail-Versand)',
        'exposure.port.53': 'DNS (Namensauflösung)',
        'exposure.port.80': 'HTTP (unverschlüsselte Webseite)',
        'exposure.port.81': 'HTTP (Webserver oder Proxy)',
        'exposure.port.110': 'POP3 (E-Mail-Abruf)',
        'exposure.port.111': 'RPC (Netzdienst)',
        'exposure.port.135': 'Windows RPC',
        'exposure.port.139': 'Windows-Dateifreigabe (alt)',
        'exposure.port.143': 'IMAP (E-Mail)',
        'exposure.port.389': 'LDAP (Verzeichnisdienst)',
        'exposure.port.443': 'HTTPS (Webseite)',
        'exposure.port.445': 'Windows-Dateifreigabe (SMB)',
        'exposure.port.515': 'LPD (Drucken)',
        'exposure.port.548': 'AFP (Dateifreigabe von Apple)',
        'exposure.port.554': 'RTSP (Kamera-Stream)',
        'exposure.port.587': 'SMTP (E-Mail-Versand mit Anmeldung)',
        'exposure.port.631': 'IPP (Drucken)',
        'exposure.port.993': 'IMAP über TLS (E-Mail)',
        'exposure.port.995': 'POP3 über TLS (E-Mail)',
        'exposure.port.1433': 'Microsoft SQL Server',
        'exposure.port.1521': 'Oracle-Datenbank',
        'exposure.port.1723': 'PPTP (altes VPN)',
        'exposure.port.1883': 'MQTT (Geräte-Kommunikation)',
        'exposure.port.2049': 'NFS (Dateifreigabe)',
        'exposure.port.2375': 'Docker (unverschlüsselt)',
        'exposure.port.2376': 'Docker (verschlüsselt)',
        'exposure.port.3000': 'Entwicklungs-Server',
        'exposure.port.3306': 'MySQL-Datenbank',
        'exposure.port.3389': 'Remote-Desktop (Windows)',
        'exposure.port.5000': 'Entwicklungs-Server',
        'exposure.port.5432': 'PostgreSQL-Datenbank',
        'exposure.port.5555': 'Android-Debugging',
        'exposure.port.5900': 'VNC (Bildschirmfreigabe)',
        'exposure.port.5985': 'Windows-Fernverwaltung (HTTP)',
        'exposure.port.6379': 'Redis-Datenbank',
        'exposure.port.8000': 'Entwicklungs-Server',
        'exposure.port.8006': 'Proxmox-Weboberfläche',
        'exposure.port.8080': 'HTTP (Proxy oder Webseite)',
        'exposure.port.8123': 'Home Assistant',
        'exposure.port.8443': 'HTTPS (alternative Webseite)',
        'exposure.port.8883': 'MQTT über TLS',
        'exposure.port.9000': 'Verwaltungsoberfläche',
        'exposure.port.9090': 'Prometheus (Überwachung)',
        'exposure.port.9100': 'Drucken (Rohdaten)',
        'exposure.port.9200': 'Elasticsearch',
        'exposure.port.10000': 'Webmin (Verwaltung)',
        'exposure.port.11211': 'Memcached',
        'exposure.port.27017': 'MongoDB',
        'exposure.port.32400': 'Plex (Medienserver)',
        'security.title': 'Sicherheit',
        'security.subtitle': 'Überwachung auf Angriffe und auffälligen DNS-Verkehr.',
        'security.load_failed': 'Der Sicherheitsmonitor konnte nicht geladen werden.',
        'security.tab_incidents': 'Vorfälle',
        'security.tab_new_domains': 'Neue Domains',
        'security.tab_blocks': 'Sperren',
        'security.tab_automation': 'Automatik',
        'security.tab_port_scans': 'Portscans',
        'security.audit.action.portScan.config': 'Portscan-Einstellungen',
        'security.port_scans.dry_run_banner':
            'Nur Probelauf: Diese Ansicht notiert nur, welche Adressen gesperrt würden. Es wird nie etwas gesperrt, und es entstehen keine Vorfälle und keine Benachrichtigungen.',
        'security.port_scans.monitor_off':
            'Der Sicherheitsmonitor ist aus, deshalb werden keine neuen Firewall-Protokolldaten gesammelt.',
        'security.port_scans.source_unconfigured':
            'OPNsense ist nicht verbunden oder der Detektor „opnsenseFirewall“ ist aus. Es gibt keine Firewall-Protokolldaten.',
        'security.port_scans.source_error':
            'Das Firewall-Protokoll konnte nicht gelesen werden. Prüfe die OPNsense-Verbindung.',
        'security.port_scans.config_disabled':
            'Die Portscan-Erkennung ist aus. Schalte sie ein, um neue Daten zu sammeln.',
        'security.port_scans.settings_title': 'Einstellungen',
        'security.port_scans.enabled': 'Portscan-Erkennung',
        'security.port_scans.enabled_hint': 'Sammelt neue Daten aus dem Firewall-Protokoll.',
        'security.port_scans.min_ports': 'Mindestanzahl an Ports',
        'security.port_scans.min_ports_hint': 'Verschiedene Ports im Zeitfenster (5 bis 100).',
        'security.port_scans.window_minutes': 'Zeitfenster in Minuten',
        'security.port_scans.window_minutes_hint': 'Zeitfenster zum Zählen der Ports (1 bis 60).',
        'security.port_scans.exceptions': 'Ausnahmen',
        'security.port_scans.exceptions_hint':
            'Eine IPv4-Adresse oder ein Netz (CIDR) pro Zeile. Diese Adressen werden nie als „würde sperren“ gezählt.',
        'security.port_scans.save': 'Einstellungen speichern',
        'security.port_scans.saved': 'Portscan-Einstellungen gespeichert.',
        'security.port_scans.save_failed': 'Die Einstellungen konnten nicht gespeichert werden.',
        'security.port_scans.load_failed': 'Portscan-Daten konnten nicht geladen werden.',
        'security.port_scans.counts_title': '„Würde sperren“-Entscheidungen',
        'security.port_scans.count_hour': '{0} von {1} in der letzten Stunde',
        'security.port_scans.count_day': '{0} von {1} in den letzten 24 Stunden',
        'security.port_scans.col_address': 'Adresse',
        'security.port_scans.col_status': 'Status',
        'security.port_scans.col_ports': 'Ports',
        'security.port_scans.col_first_seen': 'Erst gesehen',
        'security.port_scans.col_last_seen': 'Zuletzt gesehen',
        'security.port_scans.empty': 'Noch keine Portscans gefunden.',
        'security.port_scans.status_wouldBlock': 'Würde sperren',
        'security.port_scans.status_limit': 'Limit erreicht',
        'security.port_scans.status_protected': 'Geschützt',
        'security.port_scans.reason_exception': 'Ausnahme',
        'security.port_scans.reason_ignored': 'Ignorierte Adresse',
        'security.port_scans.reason_admin': 'Admin-Adresse',
        'security.port_scans.reason_admins_unavailable': 'Admin-Adressen nicht verfügbar',
        'security.port_scans.error_invalid_config': 'Die Einstellungen sind ungültig.',
        'security.port_scans.error_invalid_enabled': 'Der Schalter ist ungültig.',
        'security.port_scans.error_invalid_min_ports': 'Gib eine Portanzahl von 5 bis 100 ein.',
        'security.port_scans.error_invalid_window': 'Gib ein Zeitfenster von 1 bis 60 Minuten ein.',
        'security.port_scans.error_invalid_exceptions':
            'Prüfe die Ausnahmen: eine IPv4-Adresse oder ein Netz pro Zeile, höchstens 100.',
        'security.port_scans.error_unknown_field': 'Die Einstellungen enthalten ein unbekanntes Feld.',
        'wazuh.response.block_ip': 'Adresse auf diesem Gerät sperren',
        'wazuh.response.lock_user': 'Benutzer sperren',
        'wazuh.response.duration': 'Dauer',
        'wazuh.response.duration_60': '1 Stunde',
        'wazuh.response.duration_480': '8 Stunden',
        'wazuh.response.duration_1440': '24 Stunden',
        'wazuh.response.confirm_title': 'An Wazuh übergeben?',
        'wazuh.response.confirm_block': 'Die Adresse {0} wird auf diesem Gerät für {1} gesperrt. Die Sperre endet von selbst, vorher ist sie nur am Gerät aufhebbar.',
        'wazuh.response.confirm_lock': 'Der Benutzer {0} wird auf diesem Gerät für {1} gesperrt. Die Sperre endet von selbst, vorher ist sie nur am Gerät aufhebbar.',
        'wazuh.response.private_warning': 'Das ist eine interne Adresse. Die Sperre betrifft auch Geräte im eigenen Netz.',
        'wazuh.response.private_confirm': 'Ich weiß, dass das eine interne Adresse ist',
        'wazuh.response.handed_over': 'An Wazuh übergeben',
        'wazuh.response.failed': 'Wazuh hat die Anfrage abgelehnt.',
        'wazuh.response.note': 'Wazuh führt den Auftrag aus, sobald das Gerät ihn abholt.',
        'security.blocks.wazuh_title': 'Wazuh-Gerätesperren',
        'security.blocks.wazuh_empty': 'Keine Wazuh-Sperren.',
        'security.blocks.wazuh_sent': 'An Wazuh übergeben',
        'security.blocks.wazuh_pending': 'Wird übergeben',
        'security.blocks.wazuh_error': 'Fehler',
        'security.blocks.wazuh_remaining': '{0}',
        'security.blocks.wazuh_block_ip': 'Adresse sperren',
        'security.blocks.wazuh_lock': 'Benutzer sperren',
        'security.blocks.wazuh_note': 'Endet von selbst nach der Zeit; vorher nur am Gerät aufhebbar.',
        'security.automation.state_off': 'Automatik ist aus',
        'security.automation.state_on': 'Automatik ist an',
        'security.automation.master_hint': 'Standardmäßig aus. Neue Regeln starten als Probelauf.',
        'security.automation.enable': 'Einschalten',
        'security.automation.disable': 'Ausschalten',
        'security.automation.enable_confirm': 'Automatik einschalten? Aktive Regeln dürfen dann automatisch sperren.',
        'security.automation.disable_confirm': 'Automatik ausschalten?',
        'security.automation.no_rules': 'Noch keine Regeln.',
        'security.automation.rules_title': 'Regeln',
        'security.automation.add_rule': 'Neue Regel',
        'security.automation.edit': 'Bearbeiten',
        'security.automation.delete': 'Löschen',
        'security.automation.delete_confirm': 'Diese Regel löschen?',
        'security.automation.dry_run': 'Probelauf',
        'security.automation.active': 'Aktiv',
        'security.automation.activate': 'Aktivieren',
        'security.automation.activate_confirm': 'Diese Regel aktivieren? Sie darf dann automatisch sperren.',
        'security.automation.deactivate': 'Zurück zum Probelauf',
        'security.automation.emergency': 'Automatik ausschalten und automatische Sperren aufheben',
        'security.automation.emergency_confirm': 'Das schaltet die Automatik aus und hebt alle automatischen Sperren auf. Wazuh-Sperren enden von selbst.',
        'security.automation.emergency_done': 'Automatik aus, {0} automatische Sperren aufgehoben.',
        'security.automation.next_allowed': 'Noch möglich: {0} Sperren in dieser Stunde, {1} heute',
        'security.automation.log_empty': 'Noch nichts passiert.',
        'security.automation.log_dry_run': 'Hätte {0} für {1} gesperrt (Regel: {2}).',
        'security.automation.log_applied': 'Gesperrt: {0} für {1} (Regel: {2}).',
        'security.automation.log_refused': 'Nicht gesperrt: {0} (Regel: {1}, Grund: {2}).',
        'security.automation.log_limit': 'Nicht ausgeführt (Regel: {0}, Grund: {1}).',
        'security.automation.log_unknown': 'Unbekanntes Ergebnis (Regel: {0}).',
        'security.automation.log_error': 'Fehler (Regel: {0}, Grund: {1}).',
        'security.automation.log_started': 'Gestartet (Regel: {0}).',
        'security.automation.action_device_internet': 'Internet-Zugang des Geräts',
        'security.automation.action_device_dns': 'DNS des Geräts',
        'security.automation.action_remote_ip': 'Angreifer-Adresse',
        'security.automation.action_wazuh_block_ip': 'Angreifer-Adresse auf dem Gerät',
        'security.automation.sentence': 'Bei {0} ab {1}: {2} {3} sperren.',
        'security.automation.duration_60': '1 Stunde',
        'security.automation.duration_480': '8 Stunden',
        'security.automation.duration_1440': '24 Stunden',
        'security.automation.form_name': 'Name',
        'security.automation.form_types': 'Vorfallsarten',
        'security.automation.form_severity': 'Mindest-Schwere',
        'security.automation.form_action': 'Aktion',
        'security.automation.form_device': 'Nur dieses Gerät',
        'security.automation.form_subject': 'Betreff enthält (leer = beliebig)',
        'security.automation.form_duration': 'Dauer',
        'security.automation.form_save': 'Speichern',
        'security.automation.form_cancel': 'Abbrechen',
        'security.automation.save_failed': 'Speichern fehlgeschlagen.',
        'security.automation.load_failed': 'Die Automatik konnte nicht geladen werden.',
        'security.automation.account_lock_note': 'Benutzer-Sperren werden nie automatisiert.',
        'security.automation.all_devices': 'Alle Geräte',
        'security.automation.log_title': 'Protokoll',
        'security.automation.emergency_failed': 'Automatik aus. {0} automatische Sperren aufgehoben, {1} konnten nicht aufgehoben werden.',
        'security.automation.error_invalid_enabled': 'Der Schalter fehlt oder ist ungültig.',
        'security.automation.error_invalid_rules': 'Die Regeln fehlen oder sind ungültig.',
        'security.automation.error_too_many_rules': 'Zu viele Regeln. Nimm höchstens 20.',
        'security.automation.error_duplicate_rule_id': 'Zwei Regeln haben dieselbe ID.',
        'security.automation.error_invalid_rule': 'Eine Regel ist unvollständig oder ungültig.',
        'security.automation.error_invalid_action': 'Die Aktion ist unbekannt.',
        'security.automation.error_invalid_types': 'Die Vorfallsarten fehlen oder sind ungültig.',
        'security.automation.error_invalid_severity': 'Die Mindest-Schwere ist ungültig.',
        'security.automation.error_invalid_device': 'Das Gerät ist ungültig.',
        'security.automation.error_invalid_subject': 'Der Betreff-Filter ist ungültig.',
        'security.automation.error_invalid_duration': 'Die Dauer ist ungültig.',
        'security.automation.error_invalid_combination': 'Diese Kombination aus Aktion, Arten und Schwere ist nicht erlaubt.',
        'security.automation.error_new_rule_not_dry_run': 'Eine neue Regel muss als Probelauf starten.',
        'security.automation.error_unknown_rule_id': 'Die Regel-ID ist unbekannt.',
        'security.automation.error_activation_not_confirmed': 'Die Aktivierung wurde nicht bestätigt.',
        'security.automation.error_unknown_field': 'Es wurde ein unbekanntes Feld gesendet.',
        'security.automation.error_unknown_rule_field': 'Eine Regel hat ein unbekanntes Feld.',
        'security.automation.error_rules_file_invalid': 'Die gespeicherte Automatik-Datei ist beschädigt.',
        'security.automation.log_reason_invalid_kind': 'Die Art der Sperre ist unbekannt.',
        'security.automation.log_reason_invalid_target': 'Das Ziel lässt sich nicht sperren.',
        'security.automation.log_reason_invalid_duration': 'Die Dauer ist ungültig.',
        'security.automation.log_reason_unknown_device': 'Das Gerät ist unbekannt.',
        'security.automation.log_reason_no_addresses': 'Das Gerät hat keine Adresse.',
        'security.automation.log_reason_not_configured': 'Sperren sind nicht eingerichtet.',
        'security.automation.log_reason_allowlist_mode': 'Der DNS-Filter läuft im Allowlist-Modus.',
        'security.automation.log_reason_already_blocked': 'Es ist schon gesperrt.',
        'security.automation.log_reason_already_blocked_elsewhere': 'Es ist schon woanders gesperrt.',
        'security.automation.log_reason_protected_device': 'Dieses Gerät darf nicht gesperrt werden.',
        'security.automation.log_reason_requester_unknown': 'Der Absender ist unbekannt.',
        'security.automation.log_reason_backend_failed': 'Der Hintergrunddienst hat die Anfrage nicht angenommen.',
        'security.automation.log_reason_protection_unavailable': 'Der Schutz konnte nicht geprüft werden, deshalb wurde nichts gesperrt.',
        'security.automation.log_reason_invalid_action': 'Die Aktion ist unbekannt.',
        'security.automation.log_reason_invalid_index': 'Der Meldungs-Index ist ungültig.',
        'security.automation.log_reason_invalid_id': 'Die Meldungs-ID ist ungültig.',
        'security.automation.log_reason_finding_not_found': 'Die Meldung wurde nicht gefunden.',
        'security.automation.log_reason_finding_too_old': 'Die Meldung ist zu alt.',
        'security.automation.log_reason_agent_not_found': 'Das Gerät wurde in Wazuh nicht gefunden.',
        'security.automation.log_reason_agent_inactive': 'Das Gerät ist nicht verbunden.',
        'security.automation.log_reason_agent_version': 'Die Geräteversion wird nicht unterstützt.',
        'security.automation.log_reason_invalid_address': 'Die Adresse ist ungültig.',
        'security.automation.log_reason_protected_address': 'Diese Adresse darf nicht gesperrt werden.',
        'security.automation.log_reason_private_requires_confirm': 'Eine interne Adresse braucht eine Bestätigung.',
        'security.automation.log_reason_invalid_user': 'Der Benutzername ist ungültig.',
        'security.automation.log_reason_unknown_user': 'Der Benutzer ist unbekannt.',
        'security.automation.log_reason_system_account': 'Systemkonten dürfen nicht gesperrt werden.',
        'security.automation.log_reason_last_admin': 'Der letzte Admin darf nicht gesperrt werden.',
        'security.automation.log_reason_inventory_unknown': 'Das Geräteinventar ist unbekannt.',
        'security.automation.log_reason_duplicate': 'Es gibt das schon.',
        'security.automation.log_reason_rate_limited': 'Zu viele Anfragen in kurzer Zeit.',
        'security.automation.log_reason_no_finding': 'Keine Meldung mit Adresse gefunden.',
        'security.automation.log_reason_limit_reached': 'Das Limit für diese Stunde oder diesen Tag ist erreicht.',
        'security.automation.log_reason_unconfirmed': 'Wazuh hat die Anfrage nicht bestätigt.',
        'security.automation.log_reason_write_failed': 'Wazuh hat die Anfrage nicht angenommen.',
        'security.automation.log_reason_unknown': 'Etwas ist schiefgegangen.',
        'security.blocks.wazuh_unknown': 'Unklar, ob Wazuh den Auftrag bekommen hat',
        'security.tab_audit': 'Änderungsprotokoll',
        'security.tab_posture': 'Prüfung',
        'security.tab_settings': 'Einstellungen',
        'security.time.seconds_ago': 'vor {0} s',
        'security.time.minutes_ago': 'vor {0} Min.',
        'security.time.hours_ago': 'vor {0} Std.',
        'security.time.days_ago': 'vor {0} Tagen',
        'security.time.days_ago_one': 'vor 1 Tag',
        'security.time.never': 'Nie',
        'security.value.yes': 'Ja',
        'security.value.no': 'Nein',
        'security.severity.high': 'Hoch',
        'security.severity.medium': 'Mittel',
        'security.severity.low': 'Niedrig',
        'security.incidents.open': 'offen',
        'security.incidents.filter_status': 'Status',
        'security.incidents.filter_severity': 'Schweregrad',
        'security.incidents.filter_search': 'Suche',
        'security.incidents.search_placeholder': 'Gerät, IP oder Domain',
        'security.incidents.status_open': 'Offen',
        'security.incidents.status_acknowledged': 'Bestätigt',
        'security.incidents.status_all': 'Alle',
        'security.incidents.severity_all': 'Alle Schweregrade',
        'security.incidents.acknowledge': 'Bestätigen',
        'security.incidents.acknowledged': 'Bestätigt',
        'security.incidents.reopen': 'Wieder öffnen',
        'security.incidents.mute_device': 'Auf diesem Gerät ignorieren',
        'security.incidents.mute_everywhere': 'Überall ignorieren',
        'security.incidents.mute_everywhere_title': 'Diesen Vorfall überall ignorieren?',
        'security.incidents.mute_everywhere_message':
            'Zukünftige Meldungen dieser Art werden überall unterdrückt. Du kannst die Regel jederzeit unten entfernen.',
        'security.incidents.ack_all': 'Alle bestätigen',
        'security.incidents.ack_all_title': 'Alle offenen Vorfälle bestätigen?',
        'security.incidents.ack_all_message':
            'Sie bleiben in der Liste, zählen aber nicht mehr als offen.',
        'security.incidents.ack_all_toast': 'Alle Vorfälle bestätigt.',
        'security.incidents.acknowledged_toast': 'Vorfall bestätigt.',
        'security.incidents.reopened_toast': 'Vorfall wieder geöffnet.',
        'security.incidents.muted_toast': 'Ignorier-Regel gespeichert.',
        'security.incidents.action_failed': 'Die Aktion ist fehlgeschlagen.',
        'security.incidents.actions': 'Aktionen',
        'security.incidents.disable_ids_rule': 'Regel in der OPNsense ausschalten',
        'security.incidents.disable_ids_rule_title': 'Regel {0} ausschalten?',
        'security.incidents.disable_ids_rule_message':
            'Das gilt für alle Geräte. Die Firewall meldet diesen Angriff dann nicht mehr. Du kannst die Regel hier wieder einschalten.',
        'security.incidents.disable_ids_rule_toast': 'Regel ausgeschaltet.',
        'security.incidents.block_remote': 'Angreifer-Adresse sperren',
        'security.incidents.block_dns': 'DNS sperren',
        'security.incidents.block_internet': 'Internet sperren',
        'security.incidents.opnsense_not_configured_reason':
            'OPNsense ist noch nicht eingerichtet, deshalb geht das nicht.',
        'security.incidents.attacker_alias_missing_reason':
            'Es ist kein Angreifer-Alias eingerichtet, deshalb geht das nicht.',
        'security.ids_rules.title': 'Ausgeschaltete IDS-Regeln',
        'security.ids_rules.mode_detect':
            'Die OPNsense meldet Angriffe nur, sie blockiert sie nicht.',
        'security.ids_rules.mode_off': 'Die IDS ist aus.',
        'security.ids_rules.mode_prevent': 'Die IDS blockiert Angriffe.',
        'security.ids_rules.mode_unknown': 'Der IDS-Modus konnte nicht gelesen werden.',
        'security.ids_rules.empty': 'Keine Regel ist durch das Dashboard ausgeschaltet.',
        'security.ids_rules.reenable': 'Wieder einschalten',
        'security.ids_rules.reapply': 'Erneut anwenden',
        'security.ids_rules.current_enabled': 'An',
        'security.ids_rules.current_disabled': 'Aus',
        'security.ids_rules.current_unknown': 'Unbekannt',
        'security.ids_rules.disabled_by': 'Ausgeschaltet von {0}',
        'security.ids_rules.load_failed': 'Die ausgeschalteten Regeln konnten nicht geladen werden.',
        'security.ids_rules.reenabled_toast': 'Regel wieder eingeschaltet.',
        'security.ids_rules.reapplied_toast': 'Regeln erneut angewendet.',
        'security.ids_rules.action_failed': 'Die Aktion ist fehlgeschlagen.',
        'security.incidents.last_seen': 'Zuletzt gesehen {0}',
        'security.incidents.event_count': '{0} Ereignisse',
        'security.incidents.details': 'Details',
        'security.incidents.diagnose': 'Diagnose öffnen',
        'security.incidents.empty_open': 'Keine offenen Vorfälle',
        'security.incidents.empty_filtered': 'Keine Vorfälle passen zu den Filtern',
        'security.incidents.empty_desc': 'Der Monitor hat nichts Auffälliges gefunden.',
        'security.incidents.empty_incomplete':
            'Der Monitor ist aus oder läuft nicht, daher kann diese Liste unvollständig sein.',
        'security.incidents.load_failed': 'Die Vorfälle konnten nicht geladen werden.',
        'security.incidents.monitor_off_title': 'Sicherheitsmonitor ist aus',
        'security.incidents.monitor_off_desc':
            'Es werden keine Anfragen ausgewertet und keine Vorfälle gesammelt.',
        'security.incidents.monitor_off_button': 'Einstellungen öffnen',
        'security.incidents.not_running': 'Die Überwachung läuft nicht richtig',
        'security.incidents.not_running_desc':
            'Der letzte Lauf ist fehlgeschlagen oder liegt über 5 Minuten zurück. Prüfe Backend und Protokoll.',
        'security.incidents.last_success': 'Letzter erfolgreicher Lauf',
        'security.incidents.last_error': 'Letzter Fehler',
        'security.incidents.truncated':
            'Nicht alle Anfragen konnten ausgewertet werden. Das Ergebnis kann unvollständig sein.',
        'security.incidents.mutes_title': 'Aktive Ignorier-Regeln ({0})',
        'security.incidents.mute_any_subject': 'Beliebiger Betreff',
        'security.incidents.mute_scope_everywhere': 'Überall',
        'security.incidents.mute_scope_device': 'Nur auf {0}',
        'security.incidents.remove_mute': 'Entfernen',
        'security.incidents.mute_removed': 'Ignorier-Regel entfernt.',
        'security.incidents.mute_remove_failed':
            'Die Ignorier-Regel konnte nicht entfernt werden.',
        'security.incident_type.malware': 'Malware- oder Phishing-Domain',
        'security.incident_type.malware_hint':
            'Ein Gerät wollte eine bekannte schädliche Domain aufrufen. Prüfe das Gerät auf Malware und lass Safe Browsing an.',
        'security.incident_type.dnsBypass': 'Umgehung des DNS-Filters',
        'security.incident_type.dnsBypass_hint':
            'Ein Gerät hat einen DoH-, VPN- oder Tor-Dienst kontaktiert. Solche Apps umgehen deinen DNS-Filter; blockiere oder entferne sie, wenn du sie nicht nutzt.',
        'security.incident_type.dnsDirect': 'Direkter DNS-Zugriff',
        'security.incident_type.dnsDirect_hint':
            'Ein Gerät hat DNS-Anfragen am Server vorbei geschickt. Leite Port 53 und 853 auf den DNS-Server um oder blockiere sie an der Firewall.',
        'security.incident_type.tunneling': 'Möglicher DNS-Tunnel',
        'security.incident_type.tunneling_hint':
            'Viele zufällige Subdomains zeigen auf eine Domain. Das sieht nach Datenschmuggel aus; prüfe das Gerät.',
        'security.incident_type.queryAnomaly': 'Ungewöhnlich viele Anfragen',
        'security.incident_type.queryAnomaly_hint':
            'Dieses Gerät hat viel häufiger als sonst gefragt. Suche nach einer Update-Schleife oder einem kompromittierten Gerät.',
        'security.incident_type.nxdomainAnomaly': 'Viele fehlgeschlagene Anfragen',
        'security.incident_type.nxdomainAnomaly_hint':
            'Dieses Gerät hat nach Domains gefragt, die es nicht gibt. Oft Adware oder eine falsch eingestellte App; prüfe das Gerät.',
        'security.incident_type.quietDeviceNewDomain': 'Neue Domain auf einem ruhigen Gerät',
        'security.incident_type.quietDeviceNewDomain_hint':
            'Ein Gerät mit festen Domains hat plötzlich eine neue angefragt. Prüfe, ob sich das Gerät normal verhält.',
        'security.incident_type.newDomainBurst': 'Viele neue Domains',
        'security.incident_type.newDomainBurst_hint':
            'Ein Gerät hat innerhalb einer Stunde viele nie gesehene Domains angefragt. Prüfe, ob das zum Gerät passt.',
        'security.incident_type.ids': 'IDS-Warnung',
        'security.incident_type.ids_hint':
            'Eine Regel hat den Verkehr gemeldet. Das ist nicht immer ein Angriff: Manche Regeln melden nur ungewöhnlichen Verkehr. Lies die Erklärung und prüfe die Signatur.',
        'security.ids_explain.malware.title': 'Bekannte Schadsoftware',
        'security.ids_explain.malware.meaning':
            'Der Verkehr passt zu einem Muster bekannter Schadsoftware oder zu ihrem Steuerungsserver. Damit ist nicht bewiesen, dass ein Gerät infiziert ist.',
        'security.ids_explain.malware.action':
            'Wenn der Verkehr von einem deiner Geräte kam, prüfe es mit einem Virenscanner.',
        'security.ids_explain.coinminer.title': 'Krypto-Mining',
        'security.ids_explain.coinminer.meaning':
            'Der Verkehr sieht nach dem Schürfen von Kryptowährungen aus. Auf einem Gerät könnte ein Mining-Programm laufen.',
        'security.ids_explain.coinminer.action':
            'Wenn der Verkehr von einem deiner Geräte kam, suche dort nach einem Mining-Programm und entferne es, wenn du es nicht selbst eingerichtet hast.',
        'security.ids_explain.phishing.title': 'Phishing',
        'security.ids_explain.phishing.meaning':
            'Der Verkehr passt zu einer bekannten Phishing-Seite oder zu einem Phishing-Kit. Jemand könnte versuchen, Passwörter oder Daten zu stehlen.',
        'security.ids_explain.phishing.action':
            'Prüfe, welches Gerät die Adresse kontaktiert hat und ob jemand dort Daten eingegeben hat. Ändere betroffene Passwörter bei Bedarf.',
        'security.ids_explain.exploit.title': 'Angriff auf eine Schwachstelle',
        'security.ids_explain.exploit.meaning':
            'Der Verkehr sieht nach einem Versuch aus, eine Schwäche in einem Dienst oder Gerät auszunutzen. Damit ist nicht bewiesen, dass die Schwäche genutzt wurde.',
        'security.ids_explain.exploit.action':
            'Prüfe, ob der betroffene Dienst aktuell ist, und schließe den Port, wenn du ihn nicht brauchst.',
        'security.ids_explain.exploit_kit.title': 'Angriffs-Website',
        'security.ids_explain.exploit_kit.meaning':
            'Der Verkehr passt zu einer Website, die den Browser des Besuchers angreifen will, oder zu einer aktuellen Angriffskampagne. Das Öffnen könnte gefährlich sein.',
        'security.ids_explain.exploit_kit.action':
            'Öffne die Seite nicht, und prüfe, ob ein Gerät sie aufgerufen hat. Aktualisiere den Browser, wenn es so war.',
        'security.ids_explain.web_attack.title': 'Angriff auf eine Webanwendung',
        'security.ids_explain.web_attack.meaning':
            'Die Anfrage sieht nach einem Versuch aus, eine Webanwendung oder eine Datenbank anzugreifen. Damit ist nicht bewiesen, dass sich etwas verändert hat.',
        'security.ids_explain.web_attack.action':
            'Prüfe die Webanwendung und ihr Protokoll zur Zeit der Meldung und stelle sicher, dass sie aktuell ist.',
        'security.ids_explain.web_client.title': 'Gefährliche Web-Inhalte',
        'security.ids_explain.web_client.meaning':
            'Die Web-Inhalte sehen so aus, als wollten sie einen Browser oder seine Erweiterungen angreifen. Damit ist nicht bewiesen, dass der Browser betroffen war.',
        'security.ids_explain.web_client.action':
            'Prüfe, ob ein Gerät die Seite geöffnet hat, und aktualisiere den Browser und seine Erweiterungen.',
        'security.ids_explain.attack_response.title': 'Mögliches Ergebnis eines Angriffs',
        'security.ids_explain.attack_response.meaning':
            'Die Antwort ist typisch nach einem erfolgreichen Angriff. Sie könnte auch eine andere Ursache haben; prüfe das Gerät trotzdem genau.',
        'security.ids_explain.attack_response.action':
            'Prüfe das Gerät genau: Suche nach neuen Programmen, neuen Konten und ungewöhnlicher Aktivität.',
        'security.ids_explain.scan.title': 'Port-Scan',
        'security.ids_explain.scan.meaning':
            'Jemand sucht nach offenen Ports oder Diensten. Das ist aus dem Internet sehr häufig und oft automatisch.',
        'security.ids_explain.scan.action':
            'Aus dem Internet musst du nichts tun, solange der Port geschlossen ist. Kommt der Scan von einem deiner Geräte, prüfe dieses Gerät.',
        'security.ids_explain.reputation.title': 'Adresse auf einer Sperrliste',
        'security.ids_explain.reputation.meaning':
            'Die fremde Adresse steht auf einer öffentlichen Sperrliste. Das sagt nichts über den Inhalt des Verkehrs aus.',
        'security.ids_explain.reputation.action':
            'Prüfe, ob die Adresse zu einem Dienst gehört, den du nutzt. Sperre sie nur, wenn das nicht der Fall ist.',
        'security.ids_explain.tor.title': 'Tor-Adresse',
        'security.ids_explain.tor.meaning':
            'Die fremde Adresse gehört zum Tor-Netz. Das ist allein nicht schädlich.',
        'security.ids_explain.tor.action':
            'In der Regel musst du nichts tun. Prüfe nur, wenn du keinen Tor-Verkehr in deinem Netz erwartest.',
        'security.ids_explain.dos.title': 'Überlastungsversuch',
        'security.ids_explain.dos.meaning':
            'Der Verkehr sieht nach einem Versuch aus, einen Dienst zu überlasten. Damit ist nicht bewiesen, dass der Dienst ausgefallen ist.',
        'security.ids_explain.dos.action':
            'Prüfe, ob der Dienst noch antwortet und ob der Verkehr aufgehört hat.',
        'security.ids_explain.dyn_dns.title': 'Dynamischer DNS-Name',
        'security.ids_explain.dyn_dns.meaning':
            'Ein dynamischer DNS-Name wurde kontaktiert. Legitime Verwendungen sind häufig, und Schadsoftware nutzt dynamische DNS-Namen auch.',
        'security.ids_explain.dyn_dns.action':
            'Prüfe, welches Gerät den Namen genutzt hat und ob das zu dessen üblichem Verhalten passt.',
        'security.ids_explain.abused_service.title': 'Missbrauchter Dienst',
        'security.ids_explain.abused_service.meaning':
            'Ein legitimer Dienst wie Fernzugriff, ein Tunnel oder ein Dateihosting wurde genutzt. Angreifer nutzen diese Dienste auch.',
        'security.ids_explain.abused_service.action':
            'Prüfe, welches Gerät den Dienst genutzt hat und ob du ihn gestartet hast.',
        'security.ids_explain.adware.title': 'Werbung oder unerwünschte Software',
        'security.ids_explain.adware.meaning':
            'Der Verkehr passt zu Werbung oder unerwünschter Software. Das ist ärgerlich, aber kein Beweis für Schadsoftware.',
        'security.ids_explain.adware.action':
            'Prüfe, welches Gerät das zeigt, und entferne das Programm, wenn du es nicht willst.',
        'security.ids_explain.policy.title': 'Hier nicht erwünscht',
        'security.ids_explain.policy.meaning':
            'Das ist kein Angriff. Es ist eine Art von Nutzung, die manche Netze nicht möchten, zum Beispiel Chat, Spiele oder Dateitausch.',
        'security.ids_explain.policy.action':
            'Entscheide, ob diese Nutzung in deinem Netz erlaubt ist, und sperre sie nur, wenn du das willst.',
        'security.ids_explain.info.title': 'Nur ein Hinweis',
        'security.ids_explain.info.meaning':
            'Das ist nur ein auffälliger Hinweis und oft harmlos, zum Beispiel ein ungewöhnlicher User-Agent oder ein Fingerabdruck.',
        'security.ids_explain.info.action':
            'In der Regel kannst du es ignorieren. Schau nur genauer hin, wenn der Hinweis immer wieder auftaucht.',
        'security.ids_explain.protocol.title': 'Ungewöhnliche Protokollnutzung',
        'security.ids_explain.protocol.meaning':
            'Der Verkehr ist eine ungewöhnliche oder auffällige Nutzung eines Basisprotokolls wie DNS, FTP oder Telnet. Damit ist kein Angriff bewiesen.',
        'security.ids_explain.protocol.action':
            'Prüfe, welches Gerät ihn gesendet hat und ob das zu dessen üblichem Verhalten passt.',
        'security.ids_explain.retired.title': 'Alte Regel',
        'security.ids_explain.retired.meaning':
            'Das ist eine veraltete Regel, also sind Fehlalarme wahrscheinlich. Der Verkehr muss nicht gefährlich sein.',
        'security.ids_explain.retired.action':
            'In der Regel kannst du es ignorieren. Prüfe die Regel nur, wenn du sie ausschalten willst.',
        'security.ids_explain.decoder.title': 'Fehlerhaftes Paket',
        'security.ids_explain.decoder.meaning':
            'Suricata selbst hat fehlerhafte oder unerwartete Pakete gesehen. Das ist meist eine technische Besonderheit, kein Angriff.',
        'security.ids_explain.decoder.action':
            'In der Regel musst du nichts tun. Prüfe nur, wenn dieselbe Besonderheit immer wieder von einem Gerät kommt.',
        'security.ids_explain.abuse_ch.title': 'Bekannte Schadsoftware-Adresse',
        'security.ids_explain.abuse_ch.meaning':
            'Der Verkehr passt zur abuse.ch-Liste bekannter Schadsoftware-Server oder -Dateien. Damit ist nicht bewiesen, dass ein Gerät infiziert ist.',
        'security.ids_explain.abuse_ch.action':
            'Prüfe, welches Gerät sie kontaktiert hat. Wenn der Verkehr von deinem Gerät kam, prüfe es mit einem Virenscanner.',
        'security.ids_explain.unknown.title': 'Keine kurze Erklärung',
        'security.ids_explain.unknown.meaning':
            'Für diese Signatur gibt es noch keine kurze Erklärung. Schaue unten in den Regel-Fakten nach mehr Details.',
        'security.ids_explain.unknown.action':
            'Öffne die Details und lies die Regel-Fakten, oder prüfe die Signatur in OPNsense.',
        'security.ids_rule_info.title': 'Regel-Fakten aus OPNsense',
        'security.ids_rule_info.loading': 'Regel-Fakten werden geladen…',
        'security.ids_rule_info.load_failed': 'Die Regel-Fakten konnten nicht geladen werden.',
        'security.ids_rule_info.empty': 'Für diese Regel sind keine Fakten verfügbar.',
        'security.ids_rule_info.label_classtype': 'Klasse',
        'security.ids_rule_info.label_severity': 'Schweregrad',
        'security.ids_rule_info.label_confidence': 'Zuverlässigkeit',
        'security.ids_rule_info.label_malware_family': 'Schadsoftware-Familie',
        'security.ids_rule_info.label_affected_product': 'Betroffenes Produkt',
        'security.ids_rule_info.label_attack_target': 'Angriffsziel',
        'security.ids_rule_info.label_created': 'Erstellt',
        'security.ids_rule_info.label_updated': 'Geändert',
        'security.ids_rule_info.label_cves': 'CVE',
        'security.ids_rule_info.label_references': 'Referenzen',
        'security.ids_rule_info.label_mitre': 'MITRE-Technik',
        'security.incident_type.loginAttack': 'Login-Angriff',
        'security.incident_type.loginAttack_hint':
            'Mehrere fehlgeschlagene Anmeldungen am Dashboard von einer Adresse. Die Adresse ist eine Weile gesperrt; nutze ein starkes Passwort.',
        'security.incident_type.newOpenPort': 'Neuer offener Port',
        'security.incident_type.newOpenPort_hint':
            'Ein Dienst auf einem deiner Geräte hat einen Port geöffnet, den es vorher nicht hatte. Prüfe, ob du den Dienst brauchst, und schließe ihn sonst.',
        'security.incident_type.certificateExpiring': 'Zertifikat läuft ab',
        'security.incident_type.certificateExpiring_hint':
            'Ein beobachtetes Zertifikat läuft bald ab. Verlängere es beim Anbieter, bevor es ungültig wird.',
        'security.incident_type.newPortForward': 'Neue Portweiterleitung',
        'security.incident_type.newPortForward_hint':
            'Auf OPNsense ist eine neue oder geänderte Portweiterleitung aufgetaucht. Prüfe, ob sie von dir stammt und wirklich aus dem Internet erreichbar sein soll.',
        'security.incident_type.danglingDns': 'Verwaister DNS-Eintrag',
        'security.incident_type.danglingDns_hint':
            'Ein CNAME-Ziel gibt es nicht mehr. Jemand anderes könnte den Namen übernehmen; entferne oder korrigiere den Eintrag.',
        'security.incident_type.newCertificate': 'Neues Zertifikat für deine Domain',
        'security.incident_type.newCertificate_hint':
            'Ein Zertifikats-Transparenz-Log meldet ein neues Zertifikat von einem Anbieter, den du für diese Domain noch nicht gesehen hast. Prüfe, ob du es bestellt hast.',
        'security.incident_type.honeypotHit': 'Kontakt auf einer Falle',
        'security.incident_type.honeypotHit_hint':
            'Jemand hat einen Köder-Port des Dashboards angesprochen. Das Dashboard hat nichts gesendet und nichts gespeichert. Prüfe, ob die Quelle zu deinem Netz gehört.',
        'security.incident_type.syslogLogin': 'Anmeldeangriff laut Protokoll',
        'security.incident_type.syslogLogin_hint':
            'Ein Gerät meldet viele fehlgeschlagene Anmeldungen oder eine erfolgreiche Anmeldung nach mehreren Fehlern. Prüfe das Gerät und ändere bei Bedarf das Passwort.',
        'security.incident_type.uploadSpike': 'Ungewöhnlich viele gesendete Daten',
        'security.incident_type.uploadSpike_hint':
            'Ein Gerät hat viel mehr Daten über die Firewall gesendet als sonst. Prüfe, ob ein Backup, eine Cloud-Synchronisierung oder ein kompromittiertes Gerät die Ursache ist.',
        'security.incident_type.wazuhFinding': 'Wazuh: wichtiger Fund',
        'security.incident_type.wazuhFinding_hint':
            'Der Wazuh-Agent eines Geräts meldet einen Fund, den du noch nicht als normal markiert hast. Öffne die Wazuh-Seite, lies die Regel und entscheide, ob sie zu erwarten ist. Ein Angriff ist damit nicht bewiesen.',
        'security.incident_type.wazuhOffline': 'Wazuh: Gerät meldet sich nicht mehr',
        'security.incident_type.wazuhOffline_hint':
            'Ein Gerät hat sich seit mehr als einem Tag nicht mehr bei Wazuh gemeldet. Prüfe, ob es ausgeschaltet oder offline ist; wenn es laufen sollte, prüfe den Agent-Dienst.',
        'security.incident_type.wazuhNewPort': 'Wazuh: neuer offener Port',
        'security.incident_type.wazuhNewPort_hint':
            'Auf einem Gerät ist ein neuer Port offen und aus dem Netzwerk erreichbar. Das kann ein neues Programm sein. Prüfe, ob du etwas installiert hast, und schließe den Port wieder, wenn du ihn nicht brauchst. Ein Angriff ist damit nicht bewiesen.',
        'security.incident_type.wazuhNewUser': 'Wazuh: neuer Benutzer',
        'security.incident_type.wazuhNewUser_hint':
            'Auf einem Gerät ist ein neues Konto aufgetaucht, mit dem man sich anmelden kann, oder ein vorhandenes Konto wurde Admin. Das kann ein neuer Benutzer sein. Prüfe, ob du oder jemand anders das Konto angelegt hat, und entferne es, wenn du es nicht kennst. Ein Angriff ist damit nicht bewiesen.',
        'security.incident_type.wazuhExceptionRemoved':
            'Wazuh: Ausnahmen automatisch entfernt',
        'security.incident_type.wazuhExceptionRemoved_hint':
            'Das Dashboard hat seine Ausnahmen in Wazuh entfernt, weil der Ereignisverkehr auf null gefallen ist. Die Aufzeichnung läuft wieder. Sieh dir die Wazuh-Seite an, um zu sehen, was entfernt wurde.',
        'security.detail.reason': 'Grund',
        'security.detail.transport': 'Übertragen',
        'security.detail.process': 'Programm',
        'security.detail.user': 'Benutzer',
        'security.detail.admin': 'Admin',
        'security.detail.count': 'Anzahl',
        'security.detail.source': 'Quelle',
        'security.detail.category': 'Kategorie',
        'security.detail.blocked': 'Blockiert',
        'security.detail.uniqueSubdomains': 'Eindeutige Subdomains',
        'security.detail.txtShare': 'TXT-Anteil (%)',
        'security.detail.domains': 'Domains',
        'security.detail.knownDomains': 'Bekannte Domains',
        'security.detail.current': 'Aktuell',
        'security.detail.usual': 'Üblich',
        'security.detail.sid': 'Signatur-ID',
        'security.detail.action': 'Aktion',
        'security.detail.remote': 'Gegenstelle',
        'security.detail.port': 'Port',
        'security.detail.issuer': 'Aussteller',
        'security.detail.daysLeft': 'Tage bis zum Ablauf',
        'security.detail.selfSigned': 'Selbst ausgestellt',
        'security.detail.nameMatches': 'Name passt',
        'security.detail.target': 'Ziel',
        'security.detail.protocol': 'Protokoll',
        'security.detail.destinationPort': 'Externer Port',
        'security.detail.localPort': 'Interner Port',
        'security.detail.commonName': 'Name im Zertifikat',
        'security.detail.failures': 'Fehlversuche',
        'security.detail.sourceMasked': 'Quelle nicht erkennbar',
        'security.detail.agent': 'Agent',
        'security.detail.agentId': 'Agent-ID',
        'security.detail.level': 'Stufe',
        'security.detail.ruleId': 'Regel-ID',
        'security.detail.folder': 'Ordner',
        'security.detail.example': 'Beispiel',
        'security.detail.lastSeen': 'Zuletzt gesehen',
        'security.detail.hours': 'Stunden',
        'security.detail.sender': 'Meldendes Gerät',
        'security.detail.service': 'Dienst',
        'security.detail.bytes': 'Datenmenge',
        'security.detail.median': 'Übliche Menge',
        'security.detail.day': 'Tag',
        'security.domains.learning':
            'Lernphase bis {0}: Der Monitor lernt die üblichen Domains kennen.',
        'security.domains.off_title': 'Die Erkennung neuer Domains ist aus',
        'security.domains.off_desc': 'Neue Domains werden nicht erfasst.',
        'security.domains.monitor_off_title': 'Sicherheitsmonitor ist aus',
        'security.domains.monitor_off_desc': 'Es werden keine neuen Domains erfasst.',
        'security.domains.open_settings': 'Einstellungen öffnen',
        'security.domains.search': 'Domain oder Gerät suchen',
        'security.domains.count': '{0} von {1} Domains',
        'security.domains.col_domain': 'Domain',
        'security.domains.col_device': 'Gerät',
        'security.domains.col_first_seen': 'Zuerst gesehen',
        'security.domains.col_actions': 'Aktionen',
        'security.domains.empty': 'Keine neuen Domains',
        'security.domains.empty_filtered': 'Keine Domains passen zur Suche.',
        'security.domains.load_failed': 'Die neuen Domains konnten nicht geladen werden.',
        // Devices & manual blocks
        'devices.title': 'Geräte',
        'devices.subtitle': 'Freigeben ist nur eine Markierung und ändert den Netzwerkzugriff nicht.',
        'devices.load_failed': 'Die Geräte konnten nicht geladen werden.',
        'devices.search': 'Suche',
        'devices.search_placeholder': 'Name, IP, MAC, Hersteller oder Besitzer',
        'devices.filter_approval': 'Freigabe',
        'devices.approval_new': 'Neu',
        'devices.approval_approved': 'Freigegeben',
        'devices.approval_rejected': 'Abgelehnt',
        'devices.filter_type': 'Typ',
        'devices.count': 'Geräte: {0} von {1}',
        'devices.empty': 'Noch keine Geräte. Die Liste füllt sich, sobald Geräte gesehen werden.',
        'devices.empty_filtered': 'Keine Geräte passen zu den Filtern.',
        'devices.approve_all': 'Alle freigeben',
        'devices.approve_all_title': 'Alle neuen Geräte freigeben?',
        'devices.approve_all_message':
            'Neue Geräte freigeben? Betroffen sind {0}. Freigeben ist nur eine Markierung und ändert den Netzwerkzugriff nicht.',
        'devices.approve_all_toast': 'Neue Geräte freigegeben.',
        'devices.approve_failed': 'Die Geräte konnten nicht freigegeben werden.',
        'devices.col_name': 'Gerät',
        'devices.col_type': 'Typ',
        'devices.col_vendor': 'Hersteller',
        'devices.col_ip': 'IP',
        'devices.col_last_seen': 'Letzte Aktivität',
        'devices.col_approval': 'Freigabe',
        'devices.col_incidents': 'Offene Vorfälle',
        'devices.badge_dns': 'DNS gesperrt',
        'devices.badge_internet': 'Internet gesperrt',
        'devices.incidents_none': 'Keine',
        'devices.incidents_count': '{0} offen',
        'devices.random_mac_hint':
            'Private MAC-Adresse: Das Gerät kann später erneut als neu erscheinen.',
        'devices.detail_title': 'Gerät: {0}',
        'devices.field_custom_name': 'Name',
        'devices.field_type': 'Typ',
        'devices.field_owner': 'Besitzer',
        'devices.field_notes': 'Notizen',
        'devices.field_approval': 'Freigabe',
        'devices.field_mac': 'MAC-Adresse',
        'devices.field_addresses': 'Adressen',
        'devices.field_first_seen': 'Zuerst gesehen',
        'devices.field_sources': 'Quellen',
        'devices.type_none': 'Nicht gesetzt',
        'devices.save': 'Änderungen speichern',
        'devices.saved': 'Änderungen gespeichert.',
        'devices.save_failed': 'Die Änderungen konnten nicht gespeichert werden.',
        'devices.delete': 'Gerät löschen',
        'devices.delete_title': 'Dieses Gerät löschen?',
        'devices.delete_message':
            'Das Gerät wird aus der Liste entfernt. Wird es wieder gesehen, erscheint es erneut als neu.',
        'devices.deleted': 'Gerät gelöscht.',
        'devices.delete_failed': 'Das Gerät konnte nicht gelöscht werden.',
        'devices.delete_blocked_hint': 'Hebe zuerst die aktive Sperre auf.',
        'devices.blocks_title': 'Aktive Sperren',
        'devices.blocks_empty': 'Keine aktiven Sperren.',
        'devices.open_device': 'Gerät öffnen',
        'devices.unblock': 'Aufheben',
        'devices.unblocked': 'Sperre aufgehoben.',
        'devices.unblock_failed': 'Die Sperre konnte nicht aufgehoben werden.',
        'devices.address_last_seen': 'Zuletzt gesehen {0}',
        'devices.address_never': 'Nie gesehen',
        'devices.sources_none': 'Keine',
        'devices.source.adguard': 'AdGuard',
        'devices.source.technitium': 'Technitium',
        'devices.source.opnsense': 'OPNsense',
        'devices.source.arp': 'ARP',
        'devices.source.dns': 'DNS',
        'devices.type.computer': 'Computer',
        'devices.type.phone': 'Handy',
        'devices.type.tablet': 'Tablet',
        'devices.type.tv': 'Fernseher',
        'devices.type.iot': 'Smart Home',
        'devices.type.camera': 'Kamera',
        'devices.type.printer': 'Drucker',
        'devices.type.server': 'Server',
        'devices.type.network': 'Netzwerk',
        'devices.type.console': 'Konsole',
        'devices.type.other': 'Sonstiges',
        'devices.error_unknown_device':
            'Dieses Gerät ist nicht mehr in der Liste. Lade die Seite neu.',
        'devices.error_invalid_custom_name': 'Der Name ist zu lang (max. 64 Zeichen).',
        'devices.error_invalid_owner': 'Der Besitzer ist zu lang (max. 64 Zeichen).',
        'devices.error_invalid_notes': 'Die Notizen sind zu lang (max. 500 Zeichen).',
        'devices.error_invalid_type': 'Dieser Gerätetyp ist unbekannt.',
        'devices.error_invalid_approval': 'Dieser Freigabe-Status ist unbekannt.',
        'devices.error_generic': 'Die Aktion ist fehlgeschlagen. Es wurde nichts geändert.',
        'blocks.create_domain': 'Domain sperren',
        'blocks.create_dns': 'DNS sperren',
        'blocks.create_internet': 'Internet sperren',
        'blocks.create_remote': 'Angreifer-Adresse sperren',
        'blocks.explain_domain':
            'Die Domain und alle Subdomains werden für alle Geräte gesperrt.',
        'blocks.explain_dns':
            'Das Gerät bekommt keine Antworten mehr vom DNS-Server. Verbindungen direkt zu IP-Adressen bleiben möglich.',
        'blocks.explain_internet':
            'Die Firewall sperrt das Gerät. Dafür muss auf der OPNsense eine Sperrregel für den Alias eingerichtet sein.',
        'blocks.explain_remote':
            'Die Firewall sperrt diese Adresse für alle. Dafür muss auf der OPNsense eine Sperrregel für den Angreifer-Alias eingerichtet sein.',
        'blocks.target': 'Gilt für',
        'blocks.duration': 'Dauer',
        'blocks.duration_1h': '1 Stunde',
        'blocks.duration_8h': '8 Stunden',
        'blocks.duration_24h': '24 Stunden',
        'blocks.duration_until_lifted': 'Bis du sie aufhebst',
        'blocks.created': '{0}: erledigt.',
        'blocks.internet_off':
            'Internetsperren sind aus. Richte zuerst den Sperr-Alias in den OPNsense-Einstellungen ein.',
        'blocks.internet_off_link': 'Einstellungen öffnen',
        'blocks.remote_off':
            'Sperren fremder Adressen sind aus. Richte zuerst den Angreifer-Alias in den OPNsense-Einstellungen ein.',
        'blocks.kind_domain': 'Domain',
        'blocks.kind_deviceDns': 'DNS',
        'blocks.kind_deviceInternet': 'Internet',
        'blocks.kind_remoteIp': 'Angreifer-Adresse',
        'blocks.state_active': 'Aktiv',
        'blocks.state_applying': 'Wird angewendet',
        'blocks.state_remove_failed': 'Aufheben fehlgeschlagen, wird wiederholt',
        'blocks.state_awaiting_address': 'Wartet auf neue Adresse',
        'blocks.state_expired': 'Abgelaufen',
        'blocks.remaining_forever': 'Bis du sie aufhebst',
        'blocks.remaining_minutes': 'Noch {0} Min.',
        'blocks.remaining_hours': 'Noch {0} Std.',
        'blocks.remaining_days': 'Noch {0} Tage',
        'blocks.empty': 'Keine aktiven Sperren. Es wird nichts automatisch gesperrt.',
        'blocks.empty_automation_on': 'Keine aktiven Sperren.',
        'blocks.automation_by': 'Automatik: {0}',
        'blocks.load_failed': 'Die Sperren konnten nicht geladen werden.',
        'blocks.count': 'Aktive Sperren: {0}',
        'blocks.col_kind': 'Art',
        'blocks.col_target': 'Ziel',
        'blocks.col_created_by': 'Angelegt von',
        'blocks.col_since': 'Seit',
        'blocks.col_remaining': 'Restzeit',
        'blocks.col_state': 'Status',
        'blocks.unblock': 'Aufheben',
        'blocks.unblock_title': 'Diese Sperre aufheben?',
        'blocks.unblock_message': '{0} ist sofort wieder erlaubt. Sonst ändert sich nichts.',
        'blocks.unblocked': 'Sperre aufgehoben.',
        'blocks.unblock_failed': 'Die Sperre konnte nicht aufgehoben werden.',
        'blocks.error_invalid_kind':
            'Diese Art von Sperre ist unbekannt. Es wurde nichts geändert.',
        'blocks.error_invalid_target':
            'Dieses Ziel lässt sich nicht sperren. Prüfe den Namen und versuche es erneut.',
        'blocks.error_invalid_target_remote':
            'Diese Adresse lässt sich nicht sperren (interne oder reservierte Adresse).',
        'blocks.error_invalid_duration':
            'Diese Dauer ist nicht erlaubt. Wähle eine der Möglichkeiten.',
        'blocks.error_unknown_device':
            'Dieses Gerät ist nicht mehr in der Liste. Lade die Seite neu.',
        'blocks.error_no_addresses':
            'Das Gerät hat gerade keine aktuelle Adresse. Versuche es erneut, sobald es wieder gesehen wurde.',
        'blocks.error_not_configured':
            'Für Internetsperren fehlt der Sperr-Alias in den OPNsense-Einstellungen. Richte ihn zuerst ein.',
        'blocks.error_allowlist_mode':
            'In AdGuard ist eine Allowlist aktiv. Solange sie an ist, ignoriert AdGuard gesperrte Clients. Schalte die Allowlist zuerst aus.',
        'blocks.error_already_blocked': 'Diese Sperre gibt es schon. Es wurde nichts geändert.',
        'blocks.error_already_blocked_elsewhere':
            'Die Sperre ist im Backend schon vorhanden und wurde nicht hier angelegt. Sie bleibt unberührt.',
        'blocks.error_protected_device':
            'Dieses Gerät darf nicht gesperrt werden. Es ist dein eigenes Gerät, der DNS-Server, die Firewall oder als geschützt markiert.',
        'blocks.error_requester_unknown':
            'Die Adresse dieser Anfrage ist unbekannt. Lade die Seite neu und versuche es erneut.',
        'blocks.error_backend_failed':
            'Das Backend hat nicht geantwortet. Die Sperre wurde nicht gesetzt. Prüfe die Verbindung und versuche es erneut.',
        'blocks.error_protection_unavailable':
            'Die Schutzprüfung konnte nicht laufen. Es wurde nichts gesperrt.',
        'blocks.error_not_found': 'Dieser Vorfall ist nicht mehr da. Lade die Seite neu.',
        'blocks.error_block_file_invalid':
            'Die Sperrliste ist beschädigt und konnte nicht gelesen werden. Es wurde nichts geändert.',
        'blocks.error_unknown_block': 'Diese Sperre gibt es nicht mehr. Lade die Seite neu.',
        'blocks.error_unknown': 'Die Aktion ist fehlgeschlagen. Es wurde nichts geändert.',
        'security.audit.note':
            'Änderungen direkt in der AdGuard- oder Technitium-Oberfläche erscheinen hier nicht.',
        'security.audit.col_time': 'Zeit',
        'security.audit.col_user': 'Benutzer',
        'security.audit.col_ip': 'IP',
        'security.audit.col_action': 'Aktion',
        'security.audit.col_result': 'Ergebnis',
        'security.audit.col_summary': 'Zusammenfassung',
        'security.audit.result_ok': 'OK',
        'security.audit.result_failed': 'Fehlgeschlagen',
        'security.audit.empty': 'Noch keine Änderungen protokolliert.',
        'security.audit.load_failed': 'Das Änderungsprotokoll konnte nicht geladen werden.',
        'security.audit.summary.action': 'Aktion',
        'security.audit.summary.setting': 'Einstellung',
        'security.audit.summary.enabled': 'Aktiv',
        'security.audit.summary.domain': 'Domain',
        'security.audit.summary.name': 'Name',
        'security.audit.summary.zone': 'Zone',
        'security.audit.summary.type': 'Typ',
        'security.audit.summary.ip': 'IP',
        'security.audit.summary.mac': 'MAC',
        'security.audit.summary.hostname': 'Hostname',
        'security.audit.summary.answer': 'Antwort',
        'security.audit.summary.rule': 'Regel',
        'security.audit.summary.url': 'URL',
        'security.audit.summary.whitelist': 'Whitelist',
        'security.audit.summary.protection': 'Schutz',
        'security.audit.summary.duration': 'Dauer',
        'security.audit.summary.durationMinutes': 'Dauer (Min.)',
        'security.audit.summary.filterUrl': 'Filter-URL',
        'security.audit.summary.interval': 'Intervall',
        'security.audit.summary.id': 'ID',
        'security.audit.summary.scope': 'Umfang',
        'security.audit.summary.otherFields': 'Weitere Felder',
        'security.audit.summary.incidentId': 'Vorfall',
        'security.audit.summary.sid': 'Regel',
        'security.audit.summary.attackerAlias': 'Angreifer-Alias',
        'security.audit.action.adguard.cache_clear': 'Cache leeren',
        'security.audit.action.adguard.client': 'Client-Einstellungen',
        'security.audit.action.adguard.config': 'AdGuard-Einstellungen',
        'security.audit.action.adguard.dhcp': 'AdGuard DHCP',
        'security.audit.action.adguard.filtering': 'Filterung',
        'security.audit.action.adguard.forward_rule': 'Weiterleitungsregel',
        'security.audit.action.adguard.import': 'Blocklisten aus CSV importieren',
        'security.audit.action.adguard.predefined_lists': 'Vordefinierte Blocklisten',
        'security.audit.action.adguard.protection': 'DNS-Schutz',
        'security.audit.action.adguard.querylog': 'Abfrageprotokoll leeren',
        'security.audit.action.adguard.rewrite': 'Umschreibregel',
        'security.audit.action.adguard.services': 'Blockierte Dienste',
        'security.audit.action.adguard.services_schedule': 'Dienst-Zeitplan',
        'security.audit.action.auth.login': 'Anmeldung',
        'security.audit.action.auth.login_failed': 'Fehlgeschlagene Anmeldung',
        'security.audit.action.cache.update': 'Cache-Wartung',
        'security.audit.action.cloudflare.record': 'Cloudflare-Eintrag',
        'security.audit.action.cloudflare.zone': 'Cloudflare-Zone',
        'security.audit.action.diagnose.unblock': 'Freigabe',
        'security.audit.action.import.adguard': 'Import aus AdGuard',
        'security.audit.action.opnsense.config': 'OPNsense-Einstellungen',
        'security.audit.action.security.config': 'Sicherheitseinstellungen',
        'security.audit.action.security.incidents': 'Sicherheitsvorfälle',
        'security.audit.action.security.mutes': 'Ignorier-Regeln',
        'security.audit.action.security.ids_rule': 'IDS-Regel',
        'security.audit.action.security.ids_rule_enable': 'IDS-Regel wieder an',
        'security.audit.action.system.backup': 'Sicherung',
        'security.audit.action.system.cloudflare_config': 'Cloudflare-Einstellungen',
        'security.audit.action.system.dyndns': 'DynDNS',
        'security.audit.action.system.notifications': 'Benachrichtigungseinstellungen',
        'security.audit.action.system.restore': 'Wiederherstellung',
        'security.audit.action.technitium.dhcp_scope': 'DHCP-Bereich',
        'security.audit.action.technitium.record': 'DNS-Eintrag',
        'security.audit.action.technitium.zone': 'DNS-Zone',
        'security.audit.action.zones.zone': 'Zone',
        'security.posture.all_ok': 'Alle Prüfungen bestanden.',
        'security.posture.problem_count': '{0} Prüfungen brauchen Aufmerksamkeit.',
        'security.posture.empty': 'Keine Prüfungen verfügbar.',
        'security.posture.load_failed': 'Die Prüfungen konnten nicht geladen werden.',
        'security.posture.variables': 'Variablen: {0}',
        'security.posture.stale_filters': '{0} Blocklisten sind älter als 7 Tage.',
        'security.posture.unknown_hint':
            'Das Backend konnte nicht abgefragt werden. Prüfe die Erreichbarkeit und lade neu.',
        'security.posture.status_ok': 'OK',
        'security.posture.status_warning': 'Warnung',
        'security.posture.status_critical': 'Kritisch',
        'security.posture.status_unknown': 'Unbekannt',
        'security.posture.check.defaultPassword': 'Keine Standard-Passwörter',
        'security.posture.check.weakPassword': 'Starkes Admin-Passwort',
        'security.posture.check.authSecret': 'Eindeutiges AUTH_SECRET',
        'security.posture.check.authDisabled': 'Anmeldung erforderlich',
        'security.posture.check.protection': 'DNS-Schutz aktiv',
        'security.posture.check.safeBrowsing': 'Safe Browsing aktiv',
        'security.posture.check.threatList': 'Bedrohungsliste aktiv',
        'security.posture.check.filterAge': 'Blocklisten aktuell',
        'security.posture.check.queryLog': 'Abfrageprotokoll nutzbar',
        'security.posture.check.dnssec': 'DNSSEC aktiv',
        'security.posture.check.opnsenseTls': 'OPNsense-TLS geprüft',
        'security.posture.fix.defaultPassword':
            'Setze ADMIN_PASSWORD, ADGUARD_PASS und TECHNITIUM_PASSWORD in der .env auf lange, eigene Werte und starte dann docker compose up -d.',
        'security.posture.fix.weakPassword':
            'Nutze ein ADMIN_PASSWORD mit mindestens 12 Zeichen.',
        'security.posture.fix.authSecret':
            'Erzeuge ein Geheimnis mit openssl rand -base64 32 und trage es als AUTH_SECRET in die .env ein, dann docker compose up -d. Alle müssen sich neu anmelden.',
        'security.posture.fix.authDisabled':
            'Entferne AUTH_DISABLED=true aus der .env und starte dann docker compose up -d.',
        'security.posture.fix.protection':
            'Aktiviere den DNS-Schutz in AdGuard Home unter Filter -> Allgemein.',
        'security.posture.fix.safeBrowsing':
            'Aktiviere Safe Browsing in AdGuard Home unter Filter -> Allgemein.',
        'security.posture.fix.threatList':
            'Füge in AdGuard Home unter Filter -> DNS-Blocklisten eine Bedrohungsliste hinzu.',
        'security.posture.fix.filterAge':
            'Aktualisiere deine Blocklisten in AdGuard Home unter Filter -> DNS-Blocklisten.',
        'security.posture.fix.queryLog':
            'Aktiviere das Abfrageprotokoll und schalte die Anonymisierung der Client-IP in AdGuard Home unter Einstellungen -> Allgemein ab.',
        'security.posture.fix.dnssec':
            'Aktiviere DNSSEC in AdGuard Home unter Einstellungen -> DNS-Einstellungen.',
        'security.posture.fix.opnsenseTls':
            'Nutze ein gültiges Zertifikat für OPNsense oder höre auf, die TLS-Prüfung in den OPNsense-Einstellungen zu überspringen.',
        'security.settings.monitor_title': 'Sicherheitsmonitor',
        'security.settings.enabled': 'Sicherheitsvorfälle überwachen',
        'security.settings.enabled_desc':
            'Wertet neue DNS-Anfragen aus und sammelt Vorfälle. Es wird keine Kopie des Abfrageprotokolls angelegt.',
        'security.settings.detectors_title': 'Erkennungen',
        'security.settings.opnsense_ok': 'Verbunden',
        'security.settings.opnsense_error': 'Fehler',
        'security.settings.opnsense_unconfigured': 'Nicht eingerichtet',
        'security.settings.opnsense_hint':
            'Der API-Benutzer braucht die Rechte für IDS-Warnungen und das Firewall-Protokoll. Die Firewall-Regel muss die Protokollierung aktiviert haben.',
        'security.settings.limits_title': 'Schwellen & Aufbewahrung',
        'security.settings.learning_days': 'Lernphase (Tage)',
        'security.settings.learning_days_hint':
            'Neue Domains werden erst nach dieser Zeit gemeldet.',
        'security.settings.quiet_limit': 'Grenze für ruhige Geräte',
        'security.settings.quiet_limit_hint':
            'Ein Gerät mit höchstens so vielen bekannten Domains gilt als ruhig.',
        'security.settings.burst_threshold': 'Neue Domains pro Stunde',
        'security.settings.burst_threshold_hint':
            'Löst einen Vorfall aus, wenn ein Gerät so viele in einer Stunde erreicht.',
        'security.settings.retention_days': 'Aufbewahrung (Tage)',
        'security.settings.retention_days_hint':
            'Vorfälle und neue Domains werden nach dieser Zeit gelöscht.',
        'security.settings.notify_severity': 'Benachrichtigen ab Schweregrad',
        'security.settings.notify_severity_hint':
            'Nur Vorfälle ab diesem Schweregrad werden gesendet.',
        'security.settings.ignored_ips': 'Ignorierte IP-Adressen',
        'security.settings.ignored_ips_hint':
            'Eine pro Zeile. Trage die IP des DNS-Server-Hosts selbst ein, sonst kann sein eigener Upstream-Verkehr als direkter DNS-Zugriff gemeldet werden.',
        'security.settings.save': 'Sicherheitseinstellungen speichern',
        'security.settings.saving': 'Wird gespeichert...',
        'security.settings.saved': 'Sicherheitseinstellungen gespeichert.',
        'security.settings.save_failed':
            'Die Sicherheitseinstellungen konnten nicht gespeichert werden.',
        'security.settings.load_failed':
            'Die Sicherheitseinstellungen konnten nicht geladen werden.',
        'security.settings.turn_off_title': 'Sicherheitsmonitor ausschalten?',
        'security.settings.turn_off_message':
            'Es werden keine neuen Vorfälle erkannt. Die gelernten Domains und alle Vorfälle werden gelöscht.',
        'security.settings.turn_off_confirm': 'Ausschalten',
        'security.settings.turn_off_new_domains_title':
            'Erkennung neuer Domains ausschalten?',
        'security.settings.turn_off_new_domains_message':
            'Die gelernten Domains werden gelöscht. Nach dem erneuten Einschalten beginnt eine neue Lernphase.',
        'security.settings.error.invalid_learning_days':
            'Die Lernphase muss zwischen 1 und 30 Tagen liegen.',
        'security.settings.error.invalid_quiet_limit':
            'Die Grenze für ruhige Geräte muss zwischen 5 und 200 liegen.',
        'security.settings.error.invalid_burst_threshold':
            'Der Schwellwert muss zwischen 10 und 500 Domains liegen.',
        'security.settings.error.invalid_retention':
            'Die Aufbewahrung muss zwischen 1 und 365 Tagen liegen.',
        'security.settings.error.invalid_severity': 'Wähle einen gültigen Schweregrad.',
        'security.settings.error.invalid_ip':
            'Jede Zeile muss eine gültige IP-Adresse sein (max. 100).',
        'security.detector.malware': 'Malware-Domains',
        'security.detector.malware_desc':
            'Treffer von Safe Browsing und bekannte Bedrohungs-Domains.',
        'security.detector.bypass': 'DNS-Umgehung',
        'security.detector.bypass_desc': 'DoH-, VPN-, Tor- und Relay-Dienste.',
        'security.detector.tunneling': 'DNS-Tunnel',
        'security.detector.tunneling_desc': 'Viele zufällige Subdomains unter einer Domain.',
        'security.detector.anomaly': 'Anfrage-Auffälligkeiten',
        'security.detector.anomaly_desc':
            'Deutlich mehr Anfragen oder NXDOMAIN-Antworten als sonst.',
        'security.detector.newDomains': 'Neue Domains',
        'security.detector.newDomains_desc':
            'Domains, die noch niemand im Netz angefragt hat.',
        'security.detector.opnsenseIds': 'OPNsense-IDS',
        'security.detector.opnsenseIds_desc': 'Suricata-Warnungen der Firewall.',
        'security.detector.opnsenseFirewall': 'OPNsense-Firewall-Protokoll',
        'security.detector.opnsenseFirewall_desc':
            'Direkter DNS-Zugriff am DNS-Server vorbei.',
        'nav.wazuh': 'Geräteschutz (Wazuh)',
        'wazuh.title': 'Geräteschutz (Wazuh)',
        'wazuh.subtitle': 'Sieh auf einen Blick, ob deine Computer sicher sind.',
        'wazuh.docs_link': 'Einrichtungsanleitung (GitHub)',
        'wazuh.intro_title': 'Was ist Wazuh?',
        'wazuh.intro_text': 'Wazuh beobachtet deine Computer: Es prüft Dateien, Programme und Einstellungen und meldet Probleme. Diese Seite übersetzt die Meldungen in einfache Sprache. Wazuh blockiert nichts.',
        'wazuh.requirements': 'Du brauchst einen Wazuh-5-Server auf einem eigenen Rechner oder einer VM: mindestens 8 GB RAM, 2 Kerne und 50 GB Speicher.',
        'wazuh.requirements_hint': 'Die Einrichtungsanleitung erklärt die Installation.',
        'wazuh.not_configured': 'Noch nicht verbunden',
        'wazuh.tab_overview': 'Übersicht',
        'wazuh.tab_vulnerabilities': 'Schwachstellen',
        'wazuh.tab_storage': 'Speicher',
        'wazuh.tab_add': 'Gerät hinzufügen',
        'wazuh.tab_monitoring': 'Überwachung',
        'wazuh.tab_connection': 'Verbindung',
        'wazuh.devices.upgrade_unsupported': 'Für dieses System geht das Update nur am Gerät selbst.',
        'wazuh.devices.groups_unavailable': 'Gruppen sind gerade nicht verfügbar.',
        'wazuh.devices.outdated_unavailable': 'Der Update-Stand ist gerade nicht verfügbar.',
        'wazuh.health.quiet_agents': '{0} aktive Geräte hatten seit 24 Stunden keine Meldung.',
        'wazuh.error.locked_source': 'Diese Quelle ist in Wazuh eingebaut und kann nicht verändert werden.',
        'wazuh.error.protected_integration': 'Diese Quelle schützt die Grundlagen. Bestätige zuerst die Warnung.',
        'wazuh.error.count_changed': 'Die Vorschau-Anzahl hat sich geändert. Zeige die Vorschau erneut an.',
        'wazuh.error.upgrade_unsupported': 'Für dieses System geht das Update nur am Gerät selbst.',
        'wazuh.sources.protected_warning': '„{0}“ schützt die Grundlagen. Wer es abschaltet, kann wichtige Erkennungen blind machen. Wirklich abschalten?',
        'wazuh.storage.family_rules': 'Regeln und Bedrohungsdaten',
        'wazuh.storage.retention_current': 'Läuft gerade auf {0}; noch {1} Datenströme in der Warteschlange.',
        'wazuh.storage.retention_failed': 'Aufbewahrung fehlgeschlagen: {0}',
        'wazuh.storage.retention_skipped_disk': 'Übersprungen: die Platte ist über 90 % voll.',
        'wazuh.tab_devices': 'Geräte verwalten',
        'wazuh.tab_sources': 'Quellen',
        'dashboard.status_wazuh_health': 'Zustand von Wazuh konnte nicht geprüft werden',
        'dashboard.status_wazuh_health_down': 'Wazuh hat ein Zustandsproblem',
        'security.incident_type.wazuhHealth': 'Wazuh: Zustandsproblem',
        'security.incident_type.wazuhHealth_hint': 'Das gleiche Zustandsproblem von Wazuh kam in zwei Prüfungen hintereinander.',
        'security.incident_type.containerLoop': 'Container startet ständig neu',
        'security.incident_type.containerLoop_hint':
            'Auf diesem Gerät startet ein Container immer wieder neu, etwa {0}-mal pro Stunde. Finde ihn mit docker ps -a und docker events. Das Dashboard startet oder stoppt keine Container.',
        'security.incident_type.diskSpace': 'Speicherplatz fast voll',
        'security.incident_type.diskSpace_hint':
            'Ein Speicherbereich auf diesem Gerät ist zu {0} % voll. Räume auf dem Gerät auf. Der Vorfall wird unter 88 % wieder erledigt.',
        'security.detail.perHour': 'Starts pro Stunde',
        'security.detail.mount': 'Speicherbereich',
        'security.detail.usedPercent': 'Belegt',
        'security.detail.daysUntilFull': 'Voll in etwa',
        'security.detail.topContainer': 'Häufigster Container',
        'security.detail.topCount': 'Ereignisse dafür',
        'security.detail.kind': 'Art',
        'security.detail.containersKnown': 'Containername bekannt',
        'security.detail.containers': 'Container',
        'wazuh.ops.title': 'Betriebsprüfungen',
        'wazuh.ops.unavailable': 'Gerade nicht verfügbar.',
        'wazuh.ops.no_data': 'Noch keine Daten. Die Prüfung läuft alle fünf Minuten.',
        'wazuh.ops.checked': 'Geprüft {0}.',
        'wazuh.ops.feature.docker': 'Docker',
        'wazuh.ops.feature.fileIntegrity': 'Dateiüberwachung',
        'wazuh.ops.feature.inventory': 'Bestandserfassung',
        'wazuh.ops.feature.rootkit': 'Rootkit-Prüfung',
        'wazuh.ops.feature.configCheck': 'Konfigurationsprüfung',
        'wazuh.ops.status.delivering': 'liefert Daten',
        'wazuh.ops.status.silent': 'eingeschaltet, aber es kommt nichts an',
        'wazuh.ops.status.unknown': 'nicht verfügbar',
        'wazuh.ops.status.off': 'ausgeschaltet',
        'wazuh.ops.status.not_applicable': 'Kein Docker auf diesem Gerät',
        'wazuh.ops.reason.source_off': 'Die Quelle „docker“ ist in Wazuh ausgeschaltet.',
        'wazuh.ops.reason.source_unknown': 'Es konnte nicht geprüft werden, ob die Quelle „docker“ eingeschaltet ist.',
        'wazuh.ops.reason.python_module_missing': 'Das Python-Modul „docker“ fehlt wahrscheinlich auf dem Gerät.',
        'wazuh.ops.reason.no_data': 'Eingeschaltet, aber in den letzten 24 Stunden kam nichts an.',
        'wazuh.ops.reason.no_state': 'Von diesem Gerät liegt noch kein Bestand vor. Prüfe, ob der Agent aktuell ist und starte ihn neu.',
        'wazuh.ops.reason.check_unavailable': 'Die Prüfung konnte nicht gelesen werden.',
        'wazuh.ops.next.source_off': 'Schalte die Quelle hier ein und warte kurz.',
        'wazuh.ops.next.python_module_missing': 'Installiere das Modul auf dem Gerät und starte dort den Agenten neu.',
        'wazuh.ops.next.source_unknown': 'Prüfe die Quelle „docker“ unter Quellen.',
        'wazuh.ops.next.no_data': 'Prüfe die Einstellung auf dem Gerät und warte kurz.',
        'wazuh.ops.next.no_state': 'Prüfe die Einstellung auf dem Gerät und warte kurz.',
        'wazuh.ops.next.check_unavailable': 'Prüfe es später noch einmal.',
        'wazuh.ops.enable_docker_source': 'Quelle „docker“ einschalten',
        'wazuh.ops.enable_docker_source_confirm': 'Quelle „docker“ in Wazuh einschalten? Dann werden Docker-Ereignisse aufgezeichnet.',
        'wazuh.ops.enable_docker_source_done': 'Die Quelle „docker“ ist an.',
        'wazuh.ops.enable_docker_source_failed': 'Die Quelle konnte nicht eingeschaltet werden.',
        'wazuh.ops.copy': 'Kopieren',
        'wazuh.ops.copy_command': 'Befehl kopieren',
        'wazuh.ops.storage_title': 'Speicherplatz',
        'wazuh.ops.storage_empty': 'Noch keine Speicher-Daten.',
        'wazuh.ops.storage_warn': 'Fast voll',
        'wazuh.ops.storage_network': 'Netzwerk-Speicher',
        'wazuh.ops.storage_local': 'Lokaler Speicher',
        'wazuh.ops.days_until_full': 'voll in etwa {0} Tagen',
        'wazuh.ops.forecast_unknown': 'Prognose: noch zu wenig Daten',
        'wazuh.ops.container_title': 'Container-Neustarts',
        'wazuh.ops.container_active': 'Auf diesem Gerät startet ein Container immer wieder neu.',
        'wazuh.ops.container_per_hour': 'etwa {0}-mal pro Stunde',
        'wazuh.ops.container_top': 'Am häufigsten: {0}',
        'wazuh.ops.container_unknown_top': 'Welcher Container? Führe das auf dem Gerät aus:',
        'wazuh.ops.container_find_intro': 'So findest du den Container auf dem Gerät:',
        'wazuh.ops.monitoring_title': 'Überwachung',
        'wazuh.ops.monitoring_intro': 'Eingeschaltete Funktionen sollten jeden Tag Daten liefern.',
        'wazuh.ops.overview_disk_line': '{0}: {1} ist zu {2} % voll',
        'wazuh.ops.overview_container_line': '{0}: ein Container startet ständig neu (etwa {1}-mal pro Stunde)',
        'wazuh.ops.overview_silent_line': '{0}: {1} ist eingeschaltet, aber es kommt nichts an',
        'wazuh.device.tab_storage': 'Speicherplatz',
        'wazuh.device.tab_monitoring': 'Überwachung',
        'wazuh.todo.silent_monitoring': '{0}: {1} ist eingeschaltet, aber es kommt nichts an',
        'wazuh.todo.silent_monitoring_how': 'Öffne das Gerät und prüfe die Überwachung unter Überwachung.',
        'wazuh.error.invalid_agent_id': 'Die Gerätenummer ist nicht gültig.',
        'wazuh.error.invalid_group': 'Der Gruppenname ist nicht gültig.',
        'wazuh.error.manager_agent': 'Der Manager selbst kann hier nicht verändert werden.',
        'wazuh.error.agent_not_found': 'Das Gerät wurde nicht gefunden.',
        'wazuh.error.group_not_found': 'Die Gruppe wurde nicht gefunden.',
        'wazuh.error.group_protected': 'Die Gruppe “default” kann nicht gelöscht werden.',
        'wazuh.error.group_not_empty': 'Die Gruppe hat noch Geräte. Entferne sie zuerst.',
        'wazuh.error.not_outdated': 'Das Gerät ist nicht veraltet.',
        'wazuh.error.already_member': 'Das Gerät ist schon in dieser Gruppe.',
        'wazuh.error.not_member': 'Das Gerät ist nicht in dieser Gruppe.',
        'wazuh.error.group_exists': 'Eine Gruppe mit diesem Namen gibt es schon.',
        'wazuh.error.not_supported': 'Wazuh akzeptiert diese Änderung für diese Quelle nicht.',
        'wazuh.error.not_verified': 'Die Änderung konnte nicht geprüft werden. Prüfe die Quelle erneut.',
        'wazuh.error.retention_running': 'Es läuft noch eine Löschung. Bitte später erneut versuchen.',
        'wazuh.error.cancel_failed': 'Die Löschung konnte nicht abgebrochen werden. Sie läuft noch.',
        'wazuh.error.invalid_retention': 'Wähle 30, 90, 180 oder 365 Tage.',
        'wazuh.error.invalid_index': 'Dieser Index darf nicht gelöscht werden.',
        'wazuh.error.disk_full': 'Die Platte ist dafür gerade zu voll.',
        'wazuh.health.title': 'Zustand von Wazuh',
        'wazuh.health.manager': 'Manager',
        'wazuh.health.indexer': 'Indexer',
        'wazuh.health.disk': 'Platz',
        'wazuh.health.growth': 'Wachstum pro Tag',
        'wazuh.health.growth_too_few': 'Noch zu wenig Daten',
        'wazuh.health.days_until_full': 'Voll in etwa {0} Tagen',
        'wazuh.health.rules': 'Regel-Updates',
        'wazuh.health.rules_ok': 'Aktuell',
        'wazuh.health.rules_behind': 'Regel-Updates sind zurück',
        'wazuh.health.last_event': 'Letzte Meldung',
        'wazuh.health.unavailable': 'nicht verfügbar',
        'wazuh.health.state_ok': 'OK',
        'wazuh.health.state_info': 'Hinweis',
        'wazuh.health.state_warn': 'Warnung',
        'wazuh.health.state_problem': 'Problem',
        'wazuh.health.state_unknown': 'nicht verfügbar',
        'wazuh.health.disk_used': '{0} von {1} belegt ({2} %)',
        'wazuh.health.yellow_note': 'Gelb ist bei einem Indexer normal.',
        'wazuh.health.checked': 'Geprüft {0}',
        'wazuh.devices.title': 'Geräte verwalten',
        'wazuh.devices.desc': 'Geräte neu starten, aktualisieren oder entfernen. Jede Änderung wird danach erneut geprüft.',
        'wazuh.devices.restart': 'Neu starten',
        'wazuh.devices.restart_confirm': 'Agent auf {0} neu starten? Das Gerät bleibt online, nur der Agent stoppt kurz.',
        'wazuh.devices.restart_done': 'Agent neu gestartet.',
        'wazuh.devices.upgrade': 'Aktualisieren',
        'wazuh.devices.upgrade_confirm': 'Agent auf {0} auf die Manager-Version aktualisieren? Die Aktualisierung läuft im Hintergrund.',
        'wazuh.devices.upgrade_started': 'Aktualisierung angestoßen',
        'wazuh.devices.upgrade_waiting': 'Warte auf die neue Version …',
        'wazuh.devices.upgrade_done': 'Das Gerät hat jetzt die neue Version.',
        'wazuh.devices.outdated': 'Update verfügbar',
        'wazuh.devices.remove': 'Entfernen',
        'wazuh.devices.remove_confirm': '„{0}“ aus Wazuh entfernen? Das Gerät wird aus dem Manager gelöscht. Der Agent auf dem Gerät muss danach auch deinstalliert werden, sonst meldet er sich wieder an.',
        'wazuh.devices.remove_type_hint': 'Zum Bestätigen den Gerätenamen eintippen: {0}',
        'wazuh.devices.remove_uninstall': 'Danach den Agenten auf dem Gerät auch deinstallieren (Debian/Ubuntu: dpkg -r wazuh-agent).',
        'wazuh.devices.remove_done': 'Gerät entfernt.',
        'wazuh.devices.groups_title': 'Gruppen',
        'wazuh.devices.groups_desc': 'Geräte können in mehreren Gruppen sein. Die Überwachungseinstellungen aller Gruppen werden kombiniert.',
        'wazuh.devices.create_group': 'Gruppe erstellen',
        'wazuh.devices.create_group_hint': 'Name, zum Beispiel “server”. Nur Buchstaben, Zahlen und - _ . sind erlaubt.',
        'wazuh.devices.delete_group': 'Gruppe löschen',
        'wazuh.devices.delete_group_confirm': 'Gruppe {0} löschen? Sie muss vorher leer sein.',
        'wazuh.devices.delete_group_type_hint': 'Zum Bestätigen den Gruppennamen eintippen: {0}',
        'wazuh.devices.add_to_group': 'Gruppe hinzufügen',
        'wazuh.devices.remove_from_group': 'Aus Gruppe entfernen',
        'wazuh.devices.multi_group_note': 'Dieses Gerät ist in mehreren Gruppen. Die Einstellungen werden kombiniert.',
        'wazuh.devices.loading': 'Geräte werden geladen …',
        'wazuh.devices.no_devices': 'Noch keine Geräte.',
        'wazuh.devices.prev': 'Zurück',
        'wazuh.devices.next': 'Weiter',
        'wazuh.devices.page': 'Seite {0} von {1}',
        'wazuh.devices.version': 'Version',
        'wazuh.devices.group': 'Gruppe',
        'wazuh.devices.load_failed': 'Geräte konnten nicht geladen werden.',
        'wazuh.sources.title': 'Quellen',
        'wazuh.sources.desc': 'Quellen an- oder abschalten. Eine Quelle braucht zusätzlich die Erfassung der Logdatei auf dem Gerät — dafür zeigt die Anleitung den nötigen <localfile>-Block.',
        'wazuh.sources.suggested': 'Empfohlen',
        'wazuh.sources.search_placeholder': 'Alle Quellen suchen …',
        'wazuh.sources.search_hint': 'Die übrigen Quellen erscheinen erst, wenn du suchst.',
        'wazuh.sources.locked': 'In Wazuh eingebaut — gesperrt',
        'wazuh.sources.needs_localfile': 'Die Logdatei muss auch auf dem Gerät erfasst werden.',
        'wazuh.sources.docs_link': 'Welcher <localfile>-Block nötig ist',
        'wazuh.sources.enabled': 'An',
        'wazuh.sources.disabled': 'Aus',
        'wazuh.sources.toggle_failed': 'Die Quelle konnte nicht verändert werden.',
        'wazuh.sources.load_failed': 'Quellen konnten nicht geladen werden.',
        'wazuh.sources.no_results': 'Keine Quelle gefunden.',
        'wazuh.sources.category': 'Kategorie',
        'wazuh.sources.pending': 'Übernommen, Wazuh lädt noch neu',
        'wazuh.storage.title': 'Speicher',
        'wazuh.storage.desc': 'So viel Platz nehmen die Daten. Alte Daten von Wazuh 4.x lassen sich löschen. Wazuh verwaltet den Speicher selbst; diese Regel löscht nur alte Funde.',
        'wazuh.storage.family_findings': 'Funde',
        'wazuh.storage.family_events': 'Ereignisse',
        'wazuh.storage.family_inventories': 'Bestände',
        'wazuh.storage.family_old': 'Alte Daten (4.x)',
        'wazuh.storage.family_other': 'Sonstiges',
        'wazuh.storage.total': 'Gesamt',
        'wazuh.storage.old_title': 'Alte Daten von Wazuh 4.x',
        'wazuh.storage.old_none': 'Keine alten 4.x-Daten.',
        'wazuh.storage.delete_old': 'Löschen',
        'wazuh.storage.delete_confirm': 'Index {0} ({1}) löschen? Das geht nicht rückgängig.',
        'wazuh.storage.delete_type_hint': 'Zum Bestätigen „{0}“ eintippen.',
        'wazuh.storage.delete_done': 'Index gelöscht.',
        'wazuh.storage.retention_still_running': 'Es läuft noch eine Löschung auf {0}.',
        'wazuh.storage.retention_partial': 'Eine Löschung war nur teilweise erfolgreich.',
        'wazuh.storage.retention_title': 'Funde löschen, die älter sind als',
        'wazuh.storage.retention_desc': 'Funde älter als das gewählte Alter werden einmal am Tag gelöscht. Der Platz wird nur nach und nach frei.',
        'wazuh.storage.retention_days': 'Älter als',
        'wazuh.storage.retention_preview': 'Anzahl anzeigen',
        'wazuh.storage.retention_preview_count': '{0} Funde würden gelöscht.',
        'wazuh.storage.retention_saved': 'Aufbewahrung gespeichert.',
        'wazuh.storage.retention_never': 'Noch nicht gelaufen.',
        'wazuh.storage.retention_last_run': 'Zuletzt gelaufen: {0}',
        'wazuh.storage.retention_disk_note': 'Wird übersprungen, solange die Platte über 90 % voll ist.',
        'wazuh.storage.load_failed': 'Speicher konnte nicht geladen werden.',
        'wazuh.storage.unavailable': 'nicht verfügbar',
        'wazuh.features.group': 'Gruppe',
        'wazuh.features.group_hint': 'Die Schalter gelten nur für diese Gruppe. “default” steht zuerst.',
        'wazuh.features.multi_group': 'Geräte in mehreren Gruppen kombinieren die Einstellungen aller Gruppen.',
        'wazuh.load_failed': 'Wazuh konnte nicht geladen werden.',
        'wazuh.save_failed': 'Speichern hat nicht geklappt.',
        'wazuh.save': 'Speichern',
        'wazuh.saving': 'Speichere…',
        'wazuh.saved': 'Gespeichert.',
        'wazuh.test': 'Testen',
        'wazuh.testing': 'Teste…',
        'wazuh.test_ok': 'Klappt.',
        'wazuh.test_failed': 'Hat nicht geklappt.',
        'wazuh.refresh': 'Aktualisieren',
        'wazuh.setup.step1_title': 'Schritt 1: Mit dem Wazuh-Manager verbinden',
        'wazuh.setup.step1_desc': 'Der Manager ist die Zentrale. Nimm die API auf Port 55000.',
        'wazuh.setup.step2_title': 'Schritt 2: Mit dem Indexer verbinden (optional, aber empfohlen)',
        'wazuh.setup.step2_desc': 'Der Indexer speichert Meldungen und Sicherheitslücken, meist auf Port 9200. Ohne ihn bleiben alle Geräte grau und zeigen keine Meldungen.',
        'wazuh.setup.step3_title': 'Schritt 3: Adresse für die Geräte',
        'wazuh.setup.step3_desc': 'Das ist die Adresse, über die die Agenten den Manager erreichen. Sie muss im Zertifikat des Managers stehen.',
        'wazuh.setup.connection_title': 'Verbindung',
        'wazuh.setup.indexer_skip': 'Leer lassen, um den Indexer zu überspringen.',
        'wazuh.setup.indexer_skipped': 'Übersprungen. Ohne Indexer gibt es keine Meldungen und keine Sicherheitslücken, und jedes Licht bleibt grau.',
        'wazuh.setup.ca_explained': 'Das CA-Zertifikat ist der Ausweis deines Managers; damit prüft das Dashboard, ob es wirklich mit deinem Server spricht.',
        'wazuh.setup.ca_vs_skip': 'Nimm das CA-Zertifikat. Setze „Zertifikat nicht prüfen“ nur, wenn du gerade kein Zertifikat hast, zum Beispiel beim ersten Test.',
        'wazuh.setup.skip_tls_warning': 'Warnung: Ohne Prüfung könnte sich jeder im Netz als dein Wazuh-Server ausgeben. Nutze das nur für einen kurzen Test.',
        'wazuh.setup.required': 'Bitte ausfüllen.',
        'wazuh.setup.finish': 'Verbindung speichern',
        'wazuh.field.api_url': 'Adresse des Managers',
        'wazuh.field.api_url_hint': 'Zum Beispiel https://192.168.1.20:55000',
        'wazuh.field.api_user': 'Benutzer am Manager',
        'wazuh.field.api_password': 'Passwort am Manager',
        'wazuh.field.secret_saved': 'Gespeichert. Leer lassen, um es zu behalten.',
        'wazuh.field.indexer_url': 'Adresse des Indexers',
        'wazuh.field.indexer_url_hint': 'Zum Beispiel https://192.168.1.20:9200',
        'wazuh.field.indexer_user': 'Benutzer am Indexer',
        'wazuh.field.indexer_password': 'Passwort am Indexer',
        'wazuh.field.ca_pem': 'CA-Zertifikat (PEM)',
        'wazuh.field.ca_pem_hint': 'Füge den Inhalt von root-ca.pem ein. Mehrere Zertifikate sind erlaubt.',
        'wazuh.field.ca_pem_saved': 'Ein Zertifikat ist gespeichert. Leer lassen, um es zu behalten.',
        'wazuh.field.skip_tls': 'Zertifikat nicht prüfen',
        'wazuh.field.agent_address': 'Adresse für die Geräte',
        'wazuh.field.agent_address_hint': 'IP-Adresse oder Hostname, zum Beispiel 192.168.1.20',
        'wazuh.error.not_configured': 'Wazuh ist noch nicht eingerichtet.',
        'wazuh.error.unreachable': 'Der Server ist nicht erreichbar. Prüfe Adresse und Netzwerk.',
        'wazuh.error.tls_untrusted': 'Das Zertifikat ist nicht vertrauenswürdig. Füge das CA-Zertifikat ein.',
        'wazuh.error.tls_wrong_host': 'Das Zertifikat gehört zu einem anderen Namen. Nutze die Adresse, die im Zertifikat steht.',
        'wazuh.error.bad_credentials': 'Benutzername oder Passwort ist falsch.',
        'wazuh.error.missing_permission': 'Dieser Benutzer darf das nicht. Nutze einen Benutzer mit mehr Rechten.',
        'wazuh.error.unsupported_version': 'Das ist kein Wazuh-5-Server. Nur Wazuh 5.x wird unterstützt.',
        'wazuh.error.address_not_in_certificate': 'Die Adresse für die Geräte steht nicht im Zertifikat des Managers. Ergänze sie und erstelle die Zertifikate neu.',
        'wazuh.error.rate_limited': 'Der Server ist beschäftigt. Warte kurz und versuche es erneut.',
        'wazuh.error.invalid_response': 'Der Server hat unerwartet geantwortet.',
        'wazuh.error.invalid_api_url': 'Die Manager-Adresse muss mit https:// beginnen.',
        'wazuh.error.invalid_indexer_url': 'Die Indexer-Adresse muss mit https:// beginnen.',
        'wazuh.error.invalid_api_user': 'Bitte gib einen Benutzer für den Manager an.',
        'wazuh.error.invalid_indexer_user': 'Der Indexer-Benutzer ist zu lang.',
        'wazuh.error.invalid_indexer_credentials': 'Der Indexer braucht Benutzer und Passwort.',
        'wazuh.error.invalid_agent_address': 'Gib eine IP-Adresse oder einen Hostnamen ein, sonst nichts.',
        'wazuh.error.invalid_ca': 'Das ist kein gültiges PEM-Zertifikat.',
        'wazuh.error.invalid_settings': 'Die Schalter konnten nicht gelesen werden.',
        'wazuh.error.foreign_config': 'Die Wazuh-Konfiguration wurde von Hand bearbeitet. Das Dashboard überschreibt sie nicht.',
        'wazuh.error.unknown_agent': 'Dieses Gerät kennt Wazuh nicht.',
        'wazuh.error.invalid_id': 'Ungültige Gerätenummer.',
        'wazuh.error.invalid_input': 'Prüfe die Eingabe und versuch es nochmal.',
        'wazuh.error.no_findings': 'Keine passenden Meldungen gefunden.',
        'wazuh.error.not_uniform': 'Die Meldungen sind nicht alle gleich. Es gibt keine Ausnahme dafür.',
        'wazuh.error.level_too_high': 'Hohe und kritische Meldungen lassen sich nie stoppen.',
        'wazuh.error.unknown_level':
            'Bei manchen Meldungen ist die Schwere unbekannt. Es gibt keine Ausnahme dafür.',
        'wazuh.error.protected_source': 'Diese Quelle ist geschützt. Es gibt keine Ausnahme dafür.',
        'wazuh.error.unsupported_value': 'Ein Wert enthält Zeichen, die nicht erlaubt sind.',
        'wazuh.error.missing_folder': 'Bei Dateimeldungen brauchst du einen Ordner.',
        'wazuh.error.covers_important': 'Das würde auch hohe oder kritische Meldungen verstecken.',
        'wazuh.error.limit_reached': 'Es gibt schon 20 Ausnahmen.',
        'wazuh.error.name_mismatch': 'Der Filter in Wazuh passt nicht. Es wurde nichts geändert.',
        'wazuh.error.invalid_state_file': 'Die gespeicherten Ausnahmen sind beschädigt.',
        'wazuh.error.invalid_ignore_path': 'Dieser Ordner ist nicht erlaubt.',
        'wazuh.error.protected_path': 'Das ist ein Systemordner und darf nie ausgeschlossen werden.',
        'wazuh.error.too_many_ignore_paths': 'Zu viele Ordner. Es sind höchstens 100 erlaubt.',
        'nav.patchmon': 'Updates',
        'security.audit.action.patchmon.config': 'PatchMon-Einstellungen',
        'security.audit.action.patchmon.update': 'PatchMon-Update',
        'wazuh.field.dashboard_url': 'Wazuh-Weboberfläche (Link)',
        'wazuh.field.dashboard_url_hint': 'Nur ein Link, zum Beispiel https://192.168.1.20:443. Das Dashboard ruft ihn nie auf.',
        'wazuh.error.invalid_dashboard_url': 'Die Adresse der Weboberfläche muss mit https:// beginnen und darf keine Zugangsdaten, Abfrage oder Fragment enthalten.',
        'advanced.patchmon': 'PatchMon',
        'advanced.wazuh_link': 'Wazuh',
        'advanced.not_set_up': 'Noch nicht eingerichtet',
        'patchmon.title': 'Updates (PatchMon)',
        'patchmon.subtitle': 'Offene Updates auf deinen Linux-Hosts. Du startest ein Update selbst.',
        'patchmon.tab_hosts': 'Hosts',
        'patchmon.tab_connection': 'Verbindung',
        'patchmon.refresh': 'Aktualisieren',
        'patchmon.open_in_patchmon': 'In PatchMon öffnen',
        'patchmon.not_configured_title': 'PatchMon ist noch nicht eingerichtet',
        'patchmon.not_configured_desc': 'Verbinde zuerst PatchMon, damit du offene Updates siehst. Es wird nichts automatisch aktualisiert.',
        'patchmon.setup_hint': 'Richte die Verbindung im Tab „Verbindung“ ein. Du brauchst einen API-Schlüssel zum Lesen und einen eigenen PatchMon-Benutzer zum Starten von Updates.',
        'patchmon.load_failed': 'Die Hosts konnten nicht geladen werden.',
        'patchmon.save_failed': 'Speichern hat nicht geklappt. Versuch es bitte nochmal.',
        'patchmon.saved': 'Verbindung gespeichert.',
        'patchmon.test': 'Verbindung testen',
        'patchmon.testing': 'Teste …',
        'patchmon.saving': 'Speichere …',
        'patchmon.save': 'Verbindung speichern',
        'patchmon.test_ok': 'Klappt.',
        'patchmon.test_failed': 'Klappt nicht.',
        'patchmon.summary.hosts': 'Hosts',
        'patchmon.summary.hosts_security': 'Hosts mit Sicherheitsupdates',
        'patchmon.summary.open_security': 'Offene Sicherheitsupdates',
        'patchmon.summary.reboot_needed': 'Hosts mit Neustart nötig',
        'patchmon.host.last_report': 'Letzter Bericht',
        'patchmon.host.stale': 'Veraltet',
        'patchmon.host.never': 'Nie',
        'patchmon.host.reboot_badge': 'Neustart nötig',
        'patchmon.host.security_updates': 'Sicherheitsupdates',
        'patchmon.host.updates': 'Updates',
        'patchmon.host.packages': 'Pakete',
        'patchmon.host.load_packages_failed': 'Die Pakete konnten nicht geladen werden.',
        'patchmon.packages.col_package': 'Paket',
        'patchmon.packages.col_installed': 'Installiert',
        'patchmon.packages.col_available': 'Verfügbar',
        'patchmon.packages.col_security': 'Sicherheit',
        'patchmon.packages.security_badge': 'Sicherheit',
        'patchmon.packages.none': 'Keine Pakete mit offenen Updates.',
        'patchmon.packages.no_updates': 'Aktuell',
        'patchmon.action.install_security': 'Sicherheitsupdates installieren',
        'patchmon.action.install_all': 'Alle Updates installieren',
        'patchmon.action.update_not_configured': 'Zum Starten von Updates brauchst du einen PatchMon-Benutzer. Richte ihn im Tab „Verbindung“ ein.',
        'patchmon.action.starting': 'Starte …',
        'patchmon.action.run_active': 'Für diesen Host läuft schon ein Vorgang.',
        'patchmon.confirm.title_security': 'Sicherheitsupdates installieren?',
        'patchmon.confirm.title_all': 'Alle Updates installieren?',
        'patchmon.confirm.host': 'Host',
        'patchmon.confirm.count': '{0} Pakete werden aktualisiert.',
        'patchmon.confirm.package_list': 'Pakete',
        'patchmon.confirm.note_services': 'Dienste auf dem Host können neu starten.',
        'patchmon.confirm.note_dependencies': 'Weitere abhängige Pakete können auch aktualisiert werden.',
        'patchmon.confirm.note_no_rollback': 'Es gibt keine automatische Rücksetzung.',
        'patchmon.confirm.note_no_reboot': 'Es gibt keinen automatischen Neustart. Falls ein Neustart nötig ist, startest du den Host selbst neu.',
        'patchmon.confirm.note_dns': 'Falls dieser Host das Dashboard oder die DNS-Server betreibt, kann das DNS kurz ausfallen.',
        'patchmon.confirm.start': 'Update starten',
        'patchmon.run.status.queued': 'Wartend',
        'patchmon.run.status.scheduled': 'Geplant',
        'patchmon.run.status.running': 'Läuft',
        'patchmon.run.status.agent_disconnected': 'Agent getrennt',
        'patchmon.run.status.pending_validation': 'Wartet auf Prüfung',
        'patchmon.run.status.pending_approval': 'Wartet auf Freigabe',
        'patchmon.run.status.validated': 'Geprüft',
        'patchmon.run.status.approved': 'Freigegeben',
        'patchmon.run.status.completed': 'Abgeschlossen',
        'patchmon.run.status.failed': 'Fehlgeschlagen',
        'patchmon.run.status.cancelled': 'Abgebrochen',
        'patchmon.run.status.timed_out': 'Zeit abgelaufen',
        'patchmon.run.status.unknown': 'Unbekannter Status',
        'patchmon.run.reboot_required': 'Neustart nötig',
        'patchmon.run.output': 'Ausgabe',
        'patchmon.run.no_output': 'Noch keine Ausgabe.',
        'patchmon.run.error': 'Fehler',
        'patchmon.run.unknown_result': 'Das Ergebnis ist unbekannt. Prüfe PatchMon, bevor du es nochmal versuchst. Das Update hat vielleicht schon begonnen.',
        'patchmon.run.start_failed': 'Das Update konnte nicht gestartet werden.',
        'patchmon.connection.desc': 'PatchMon liest die offenen Updates. Zum Starten eines Updates brauchst du einen eigenen PatchMon-Benutzer.',
        'patchmon.connection.api_key_desc': 'Nutze einen API-Schlüssel nur mit dem Bereich host:get. Er kann nur lesen.',
        'patchmon.connection.user_desc': 'Lege einen eigenen PatchMon-Benutzer nur für das Dashboard an.',
        'patchmon.connection.user_role': 'Gib der Rolle nur can_view_hosts und can_manage_patching.',
        'patchmon.connection.no_2fa': 'Der Benutzer darf keine Zwei-Faktor-Authentifizierung (2FA) haben.',
        'patchmon.connection.read_label': 'Lesen (API-Schlüssel)',
        'patchmon.connection.login_label': 'Anmeldung (Updates starten)',
        'patchmon.field.url': 'PatchMon-Adresse',
        'patchmon.field.url_hint': 'Zum Beispiel https://192.168.1.20:8443. http ist nur für eine private IP-Adresse erlaubt.',
        'patchmon.field.api_key': 'API-Schlüssel',
        'patchmon.field.api_key_hint': 'Nur der Bereich host:get.',
        'patchmon.field.api_secret': 'API-Geheimnis',
        'patchmon.field.username': 'PatchMon-Benutzer',
        'patchmon.field.username_hint': 'Nur zum Starten von Updates.',
        'patchmon.field.password': 'Benutzerpasswort',
        'patchmon.field.ca_pem': 'CA-Zertifikat (PEM)',
        'patchmon.field.ca_pem_hint': 'Füge das CA-Zertifikat von PatchMon ein.',
        'patchmon.field.ca_pem_saved': 'Ein Zertifikat ist gespeichert. Leer lassen, um es zu behalten.',
        'patchmon.field.skip_tls': 'Zertifikat nicht prüfen',
        'patchmon.field.secret_saved': 'Gespeichert. Leer lassen, um es zu behalten.',
        'patchmon.error.not_configured': 'PatchMon ist noch nicht eingerichtet.',
        'patchmon.error.update_not_configured': 'Zum Starten von Updates ist noch nichts eingerichtet. Trage im Tab „Verbindung“ einen PatchMon-Benutzer und ein Passwort ein.',
        'patchmon.error.unauthorized': 'Der API-Schlüssel wurde abgelehnt. Prüfe Schlüssel und Geheimnis.',
        'patchmon.error.forbidden': 'Dieser Benutzer darf das nicht. Prüfe die Rolle des PatchMon-Benutzers.',
        'patchmon.error.tfa_required': 'Für diesen Benutzer ist eine Zwei-Faktor-Authentifizierung aktiviert. Nutze einen Benutzer ohne 2FA.',
        'patchmon.error.login_failed': 'Benutzername oder Passwort ist falsch.',
        'patchmon.error.locked': 'Das Konto ist gesperrt. Warte eine Weile und versuch es dann nochmal.',
        'patchmon.error.run_active': 'Für diesen Host läuft schon ein Vorgang. Warte, bis er fertig ist.',
        'patchmon.error.not_found': 'Dieser Host oder dieser Vorgang ist PatchMon unbekannt.',
        'patchmon.error.unsupported': 'PatchMon unterstützt das hier nicht. Zum Beispiel ist bei pacman-Hosts keine Auswahl einzelner Pakete möglich.',
        'patchmon.error.unreachable': 'PatchMon ist nicht erreichbar. Prüfe Adresse und Netzwerk.',
        'patchmon.error.timeout': 'PatchMon hat nicht rechtzeitig geantwortet.',
        'patchmon.error.tls_error': 'Das Zertifikat ist nicht vertrauenswürdig. Füge das CA-Zertifikat ein.',
        'patchmon.error.invalid_response': 'PatchMon hat unerwartet geantwortet.',
        'patchmon.error.invalid_url': 'Die Adresse ist nicht erlaubt. Nutze https, oder http nur für eine private IP-Adresse. Keine Zugangsdaten, Abfrage oder Fragment.',
        'patchmon.error.invalid_api_key': 'Bitte gib einen API-Schlüssel ein.',
        'patchmon.error.invalid_username': 'Der Benutzername ist zu lang.',
        'patchmon.error.invalid_ca': 'Das ist kein gültiges PEM-Zertifikat.',
        'patchmon.error.invalid_id': 'Ungültige Host- oder Vorgangsnummer.',
        'patchmon.error.invalid_input': 'Prüfe die Eingabe und versuch es nochmal.',
        'patchmon.error.packages_changed': 'Die Pakete haben sich geändert. Lade den Host neu und versuch es nochmal.',
        'patchmon.error.nothing_to_update': 'Es gibt nichts zu aktualisieren.',
        'patchmon.error.invalid_package': 'Ein Paketname ist nicht erlaubt.',
        'patchmon.error.too_many_packages': 'Zu viele Pakete auf einmal. Es sind höchstens 100 erlaubt.',
        'patchmon.error.unknown_result': 'Das Ergebnis ist unbekannt. Prüfe PatchMon, bevor du es nochmal versuchst. Das Update hat vielleicht schon begonnen.',
        'patchmon.reboot.title': 'Neustart nötig',
        'patchmon.reboot.reason_flag': 'Das System meldet: Ein Neustart ist nötig.',
        'patchmon.reboot.reason_kernel': 'Neuer Kernel installiert: {0} (läuft noch: {1})',
        'patchmon.reboot.on_device': 'Der Neustart muss auf dem Gerät selbst gemacht werden. Das Dashboard startet das Gerät nicht neu.',
        'patchmon.reboot.open_host': 'Host in PatchMon öffnen',
        'patchmon.reboot.terminal_hint': 'In PatchMon kannst du im Tab „Terminal“ den Neustart starten.',
        'patchmon.details.title': 'Details',
        'patchmon.details.architecture': 'Architektur',
        'patchmon.details.running_kernel': 'Laufender Kernel',
        'patchmon.details.installed_kernel': 'Installierter Kernel',
        'patchmon.details.uptime': 'Laufzeit',
        'patchmon.details.last_boot': 'Letzter Start',
        'patchmon.details.cpu': 'Prozessor',
        'patchmon.details.core_one': '1 Kern',
        'patchmon.details.cores': '{0} Kerne',
        'patchmon.details.ram': 'Arbeitsspeicher',
        'patchmon.details.ram_value': '{0} GB',
        'patchmon.details.disks': 'Speicher',
        'patchmon.details.used': '{0}% belegt',
        'patchmon.details.no_data': 'Keine Details verfügbar.',
        'patchmon.history.title': 'Verlauf',
        'patchmon.history.none': 'Noch keine Läufe.',
        'patchmon.history.not_configured': 'Für den Verlauf brauchst du einen PatchMon-Benutzer. Richte ihn im Tab „Verbindung“ ein.',
        'patchmon.history.type_all': 'Alle Updates',
        'patchmon.history.type_package': 'Ausgewählte Pakete',
        'patchmon.history.type_unknown': 'Update',
        'patchmon.history.scheduled_for': 'Geplant für {0}',
        'patchmon.history.triggered_by': 'Gestartet von {0}',
        'patchmon.history.packages': '{0} Pakete',
        'patchmon.history.packages_one': '1 Paket',
        'patchmon.history.duration_label': 'Dauer',
        'patchmon.history.duration_seconds': '{0} Sek.',
        'patchmon.history.duration_minutes': '{0} Min. {1} Sek.',
        'wazuh.light.red': 'Kritisch',
        'wazuh.light.yellow': 'Prüfen',
        'wazuh.light.green': 'Gut',
        'wazuh.light.grey': 'Keine Daten',
        'wazuh.sentence.never_connected': 'Hat sich noch nicht verbunden. Starte den Agenten auf dem Gerät.',
        'wazuh.sentence.no_indexer_data': 'Noch keine Daten, weil der Indexer aus oder nicht erreichbar ist. Das ist kein gutes Zeichen.',
        'wazuh.sentence.no_data': 'Wazuh hat für dieses Gerät noch keine Daten geliefert.',
        'wazuh.sentence.old_agent':
            'Meldungen kommen an, aber kein Inventar: Der Agent ist noch Version 4.',
        'wazuh.sentence.critical_findings': '{0} kritische Meldungen in den letzten 7 Tagen. Sieh sie dir jetzt an.',
        'wazuh.sentence.critical_findings_one': '1 kritische Meldung in den letzten 7 Tagen. Sieh sie dir jetzt an.',
        'wazuh.sentence.critical_vulnerabilities': '{0} Programme haben eine kritische Sicherheitslücke. Bitte aktualisiere.',
        'wazuh.sentence.critical_vulnerabilities_one': '1 Programm hat eine kritische Sicherheitslücke. Bitte aktualisiere.',
        'wazuh.sentence.high_findings': '{0} ernste Meldungen in den letzten 7 Tagen. Bitte prüfe sie.',
        'wazuh.sentence.high_findings_one': '1 ernste Meldung in den letzten 7 Tagen. Bitte prüfe sie.',
        'wazuh.sentence.high_vulnerabilities': '{0} Programme haben bekannte Sicherheitslücken. Bitte aktualisiere.',
        'wazuh.sentence.high_vulnerabilities_one': '1 Programm hat eine bekannte Sicherheitslücke. Bitte aktualisiere.',
        'wazuh.sentence.disconnected': 'Der Agent ist seit mehr als {0} Tagen offline.',
        'wazuh.sentence.disconnected_one': 'Der Agent ist seit mehr als 1 Tag offline.',
        'wazuh.sentence.not_active': 'Der Agent ist angemeldet, aber gerade nicht verbunden.',
        'wazuh.sentence.green': 'Alles gut: Der Agent ist aktiv und meldet keine Probleme.',
        'wazuh.status.active': 'aktiv',
        'wazuh.status.disconnected': 'offline',
        'wazuh.status.pending': 'wartet',
        'wazuh.status.never_connected': 'nie verbunden',
        'wazuh.level.critical': 'kritisch',
        'wazuh.level.high': 'hoch',
        'wazuh.level.medium': 'mittel',
        'wazuh.level.low': 'niedrig',
        'wazuh.level.info': 'Info',
        'wazuh.level.informational': 'informativ',
        'wazuh.overview.all_good': 'Alles in Ordnung. Alle Geräte sind grün.',
        'wazuh.overview.summary': 'Noch nicht alles in Ordnung: {0} rot, {1} gelb, {2} grau.',
        'wazuh.overview.counts': '{0} Geräte mit Agent, davon {1} aktiv.',
        'wazuh.overview.manager': 'Manager',
        'wazuh.overview.indexer': 'Indexer',
        'wazuh.overview.ok': 'ok',
        'wazuh.overview.self_ok': 'Wazuh selbst: alles in Ordnung.',
        'wazuh.overview.self_problems': 'Wazuh selbst: Probleme bei {0}.',
        'wazuh.overview.self_details': 'Details',
        'wazuh.overview.indexer_off': 'nicht eingerichtet',
        'wazuh.overview.devices': 'Geräte',
        'wazuh.overview.no_devices': 'Noch kein Gerät hat einen Agenten. Füge eins unter „Gerät hinzufügen“ hinzu.',
        'wazuh.overview.details': 'Details anzeigen',
        'wazuh.overview.hide_details': 'Details ausblenden',
        'wazuh.overview.loading_details': 'Lade Details…',
        'wazuh.overview.technical': 'Technische Details',
        'wazuh.overview.rule': 'Regel',
        'wazuh.overview.cve': 'CVE',
        'wazuh.overview.original_title': 'Originaltitel (Englisch)',
        'wazuh.overview.category': 'Kategorie',
        'wazuh.overview.technique': 'Angriffstechnik',
        'wazuh.overview.what_to_do': 'Was tun',
        'wazuh.overview.findings': 'Meldungen (letzte 7 Tage)',
        'wazuh.overview.respond': 'Darauf reagieren',
        'wazuh.overview.vulnerable_packages': 'Verwundbare Programme',
        'wazuh.overview.failed_checks': 'Fehlgeschlagene Sicherheitsprüfungen',
        'wazuh.overview.no_findings': 'Keine Meldungen in den letzten 7 Tagen.',
        'wazuh.overview.no_vulnerabilities': 'Keine bekannten verwundbaren Programme.',
        'wazuh.overview.no_checks': 'Keine fehlgeschlagenen Prüfungen.',
        'wazuh.overview.package': 'Programm',
        'wazuh.overview.version': 'Version',
        'wazuh.overview.count': 'Anzahl',
        'wazuh.overview.level': 'Stufe',
        'wazuh.overview.agent': 'Gerät',
        'wazuh.overview.last_seen': 'Zuletzt gesehen',
        'wazuh.overview.unknown_rule': 'Unbekannte Regel',
        'wazuh.overview.never': 'nie',
        'wazuh.overview.disconnected_note': 'Der Agent ist nicht verbunden. Meldungen können veraltet sein.',
        'wazuh.overview.block_note': 'Wazuh sperrt von sich aus nichts. Sperren löst nur du aus oder die Automatik, wenn du sie einschaltest.',
        'wazuh.overview.error_part': 'Dieser Teil hat ein Problem: {0}',
        'wazuh.add.title': 'Gerät hinzufügen',
        'wazuh.add.desc': 'Wähle das System, gib dem Gerät einen Namen und führe den Befehl einmal auf dem Gerät aus.',
        'wazuh.add.platform': 'System',
        'wazuh.add.platform_windows': 'Windows',
        'wazuh.add.platform_debian': 'Linux: Debian, Ubuntu',
        'wazuh.add.platform_fedora': 'Linux: Fedora, RHEL',
        'wazuh.add.platform_macos': 'macOS (nur Apple Silicon)',
        'wazuh.add.name': 'Name des Geräts',
        'wazuh.add.name_hint': '2 bis 64 Zeichen: Buchstaben, Ziffern, Punkt, Strich, Unterstrich.',
        'wazuh.add.generate': 'Befehl erzeugen',
        'wazuh.add.generating': 'Erzeuge…',
        'wazuh.add.command_title': 'Führe das auf dem Gerät aus',
        'wazuh.add.admin_shell': 'Öffne zuerst PowerShell als Administrator.',
        'wazuh.add.copy': 'Kopieren',
        'wazuh.add.copied': 'Kopiert.',
        'wazuh.add.token_note': 'Der Befehl gilt 24 Stunden und nur für ein Gerät.',
        'wazuh.add.token_once': 'Er wird nur einmal angezeigt. Wenn du ihn verlierst, erzeuge einen neuen.',
        'wazuh.add.waiting': 'Warte, bis das Gerät erscheint…',
        'wazuh.add.found': 'Das Gerät ist verbunden.',
        'wazuh.add.not_found': 'Noch nicht da. Prüfe, ob der Befehl ohne Fehler lief.',
        'wazuh.add.timeout': 'Warten aufgegeben. Du kannst die Seite später neu laden.',
        'wazuh.add.unsupported': 'Kameras, Fernseher und Handys können den Agenten nicht ausführen. Nur Computer werden unterstützt.',
        'wazuh.add.version_unknown': 'Die Manager-Version ist unbekannt, deshalb kann kein Befehl gebaut werden. Teste zuerst die Verbindung.',
        'wazuh.add.error': 'Der Befehl konnte nicht erzeugt werden.',
        'wazuh.features.title': 'Was Wazuh beobachten soll',
        'wazuh.features.desc': 'Diese Schalter gelten für alle Geräte in der Gruppe „default“. Erst beim Speichern wird etwas geschrieben.',
        'wazuh.features.fileIntegrity': 'Dateien beobachten',
        'wazuh.features.fileIntegrity_desc': 'Wazuh merkt, wenn sich wichtige Dateien ändern.',
        'wazuh.features.watchDownloads': 'Download-Ordner beobachten',
        'wazuh.features.watchDownloads_desc': 'Neue Dateien in den Download-Ordnern werden sofort geprüft. Braucht die Dateibeobachtung.',
        'wazuh.features.rootkit': 'Nach Rootkits suchen',
        'wazuh.features.rootkit_desc': 'Sucht nach versteckten Angreifern im System.',
        'wazuh.features.configCheck': 'Sicherheitseinstellungen prüfen',
        'wazuh.features.configCheck_desc': 'Vergleicht die Einstellungen mit einer sicheren Checkliste.',
        'wazuh.features.inventory': 'Installierte Programme erfassen',
        'wazuh.features.inventory_desc': 'Nötig, um bekannte Sicherheitslücken in Programmen zu finden.',
        'wazuh.features.docker': 'Docker beobachten (nur Linux)',
        'wazuh.features.docker_desc': 'Meldet Änderungen an Containern. Standardmäßig aus.',
        'wazuh.features.save': 'Überwachung speichern',
        'wazuh.features.saved': 'Überwachung gespeichert. Geräte übernehmen sie in wenigen Minuten.',
        'wazuh.features.foreign_title': 'Diese Datei wurde von Hand bearbeitet',
        'wazuh.features.foreign_text': 'Das Dashboard überschreibt von Hand bearbeitete Wazuh-Konfigurationen nicht. Bearbeite die Datei in Wazuh oder setze sie auf die leere Vorlage zurück, um diese Schalter zu nutzen.',
        'wazuh.features.read_only': 'Nur lesen',
        'wazuh.features.never_written': 'Noch nicht gespeichert.',
        'wazuh.features.ignore_title': 'Ordner nicht überwachen',
        'wazuh.features.ignore_hint':
            'Gilt nur für diese Gruppe. Schon erfasste Meldungen bleiben sichtbar.',
        'wazuh.features.ignore_warning':
            'Dateiänderungen in diesen Ordnern meldet Wazuh dann nicht mehr, auch keine von einem Angreifer.',
        'wazuh.features.top_folders': 'Ordner mit den meisten Meldungen anzeigen',
        'wazuh.features.top_folders_loading': 'Ordner werden geladen …',
        'wazuh.features.top_folders_empty': 'Keine Dateimeldungen in den letzten 24 Stunden.',
        'wazuh.features.top_folders_load_failed': 'Die Ordner konnten nicht geladen werden.',
        'wazuh.features.top_folders_add': 'Ordner hinzufügen',
        'wazuh.features.top_folders_added': 'Ordner hinzugefügt. Er gilt erst nach „Überwachung speichern“.',
        'wazuh.features.ignore_empty': 'Noch keine Ordner ausgeschlossen.',
        'wazuh.features.ignore_placeholder': '/mnt/volumes/docker_data',
        'wazuh.features.ignore_add': 'Ordner hinzufügen',
        'wazuh.features.ignore_remove': 'Entfernen',
        'wazuh.connection.title': 'Verbindung zu Wazuh',
        'wazuh.connection.desc': 'Ändere Adressen, Benutzer oder Zertifikate. Eine neue Adresse verwirft das gespeicherte Passwort der alten Adresse.',
        'wazuh.connection.saved': 'Verbindung gespeichert.',
        'wazuh.todos.title': 'Das solltest du tun',
        'wazuh.todos.empty_ok': 'Gerade gibt es nichts zu tun.',
        'wazuh.todos.empty_missing': 'Daten fehlen gerade, deshalb gibt es keine Liste.',
        'wazuh.todo.update_kernel': 'Kernel auf {0} aktualisieren ({1} Einträge).',
        'wazuh.todo.update_kernel_how':
            'Installiere die Updates, starte neu und entferne danach nicht benutzte alte Kernel. Behalte einen alten Kernel als Fallback und entferne den laufenden nie.',
        'wazuh.todo.update_kernel_detail': 'Läuft gerade: {0}.',
        'wazuh.todo.update_kernel_old': 'Alte Kernel, die wegkönnen: {0}.',
        'wazuh.todo.update_kernel_newer': 'Neuerer Kernel wartet auf Neustart: {0}.',
        'wazuh.todo.update_kernel_other': 'Andere Kernel-Reihe, von Hand prüfen: {0}.',
        'wazuh.todo.update_packages': '{0} Programme auf {1} aktualisieren: {2}.',
        'wazuh.todo.update_packages_one': '1 Programm auf {1} aktualisieren: {2}.',
        'wazuh.todo.check_finding': '„{0}“ auf {1} prüfen ({2}-mal).',
        'wazuh.todo.agent_offline': '{0} meldet sich seit {1} Tagen nicht.',
        'wazuh.todo.agent_offline_one': '{0} meldet sich seit einem Tag nicht.',
        'wazuh.todo.config_checks': '{0} Sicherheitseinstellungen auf {1} sind nicht optimal.',
        'wazuh.todo.config_checks_how': 'Nicht dringend. Die Details stehen beim Gerät.',
        'wazuh.todo.update_agent': 'Der Agent auf {0} ist noch Version {1}.',
        'wazuh.todo.update_agent_how':
            'Aktualisiere ihn, wenn es möglich ist; auf OPNsense warte auf das Plugin-Update.',
        'wazuh.todo.at_least': 'mindestens {0}',
        'wazuh.todo.view': 'Ansehen',
        'wazuh.vuln.title': 'Schwachstellen',
        'wazuh.vuln.unavailable': 'Daten zu Schwachstellen sind gerade nicht verfügbar.',
        'wazuh.vuln.empty': 'Gerade sind keine Schwachstellen bekannt.',
        'wazuh.vuln.empty_tasks': 'Alle bekannten Schwachstellen hast du unten akzeptiert.',
        'wazuh.vuln.total': '{0} Schwachstellen insgesamt, {1} Aufgaben.',
        'wazuh.vuln.incomplete': 'Die Liste ist vielleicht nicht vollständig.',
        'wazuh.vuln.unrated': 'Nicht bewertet',
        'wazuh.vuln.on_device': 'auf {0}',
        'wazuh.vuln.and_more': 'und {0} weitere',
        'wazuh.vuln.fix_available': 'Aktualisierung verfügbar: behoben in {0}.',
        'wazuh.vuln.fix_available_no_version': 'Aktualisierung verfügbar.',
        'wazuh.vuln.no_fix': 'Noch keine Lösung.',
        'wazuh.vuln.fix_unknown': 'Lösung unbekannt.',
        'wazuh.vuln.needs_pro': 'Braucht Ubuntu Pro.',
        'wazuh.vuln.score': 'Wert {0}',
        'wazuh.vuln.running_kernel': 'Läuft gerade: {0}',
        'wazuh.vuln.unused_kernels': 'Nicht in Benutzung: {0}',
        'wazuh.vuln.kernel_remove': 'Alte Kernel auf {0} entfernen',
        'wazuh.vuln.kernel_update': 'Kernel auf {0} aktualisieren und neu starten',
        'wazuh.vuln.kernel_reboot': 'Auf {0} neu starten, damit der neue Kernel läuft',
        'wazuh.vuln.step_remove_old': 'Alte Kernel entfernen: {0}',
        'wazuh.vuln.step_reboot_newer': 'Neu starten, damit der neue Kernel {0} läuft',
        'wazuh.vuln.step_other_flavour': '{0} gehört zu einer anderen Kernel-Reihe, von Hand prüfen',
        'wazuh.vuln.step_unknown_running': 'Laufender Kernel unbekannt – vor dem Entfernen von Hand prüfen',
        'wazuh.vuln.step_restart_after_update': 'Nach der Aktualisierung neu starten',
        'wazuh.vuln.hint_zypper': 'SUSE/openSUSE: zypper verwenden – kein Befehl in dieser Übersicht',
        'wazuh.vuln.under_evaluation': 'wird noch bewertet',
        'wazuh.vuln.accept_risk': 'Risiko akzeptieren',
        'wazuh.vuln.accept_title': 'Risiko akzeptieren?',
        'wazuh.vuln.accept_confirm': 'Risiko akzeptieren',
        'wazuh.vuln.accept_intro': 'Risiko für „{0}“ auf {1} akzeptieren?',
        'wazuh.vuln.accept_consequence': 'Die Aufgabe verschwindet dann aus der Liste. Die Schwachstelle bleibt in Wazuh und wird nicht behoben.',
        'wazuh.vuln.accept_new_cve': 'Eine neue Schwachstelle (CVE) für dieses Programm lässt die Aufgabe wieder erscheinen.',
        'wazuh.vuln.accept_reason': 'Grund',
        'wazuh.vuln.accept_days': 'Gültig für',
        'wazuh.vuln.days_30': '30 Tage',
        'wazuh.vuln.days_90': '90 Tage',
        'wazuh.vuln.days_180': '180 Tage',
        'wazuh.vuln.accept_saved': 'Risiko akzeptiert.',
        'wazuh.vuln.accept_failed': 'Das Risiko konnte nicht gespeichert werden.',
        'wazuh.vuln.accept_remove': 'Akzeptanz entfernen',
        'wazuh.vuln.accept_remove_title': 'Akzeptanz entfernen?',
        'wazuh.vuln.accept_remove_confirm': 'Entfernen',
        'wazuh.vuln.accept_remove_intro': 'Die Aufgabe für „{0}“ erscheint dann wieder in der Liste.',
        'wazuh.vuln.accept_removed': 'Akzeptanz entfernt.',
        'wazuh.vuln.accepted_title': 'Akzeptierte Risiken',
        'wazuh.vuln.accepted_until': 'gültig bis {0}',
        'wazuh.vuln.critical_accepted_title': 'Kritische akzeptierte Risiken (bleiben sichtbar)',
        'wazuh.vuln.completed_title': 'Erledigt in den letzten 30 Tagen',
        'wazuh.vuln.completed_on': 'erledigt am {0}',
        'wazuh.vuln.copy': 'Kopieren',
        'wazuh.vuln.copy_failed': 'Konnte nicht kopieren.',
        'wazuh.vuln.no_command': 'Kein Befehl für diesen Gerätetyp.',
        'wazuh.vuln.previous': 'Zurück',
        'wazuh.vuln.next': 'Weiter',
        'wazuh.vuln.page': 'Seite {0} von {1}',
        'wazuh.groups.title': 'Meldungen der letzten 7 Tage',
        'wazuh.groups.empty': 'Keine wichtigen Funde in den letzten 7 Tagen.',
        'wazuh.groups.show_all': 'Alle anzeigen',
        'wazuh.groups.show_less': 'Weniger anzeigen',
        'wazuh.groups.count': '{0}-mal',
        'wazuh.groups.truncated': 'Nicht alle Meldungen sind aufgeführt.',
        'wazuh.groups.is_normal': 'Ist normal',
        'wazuh.groups.more_actions': 'Weitere Aktionen',
        'wazuh.groups.stop_recording': 'In Wazuh nicht mehr aufzeichnen',
        'wazuh.groups.stop_monitoring_folder': 'Ordner nicht mehr überwachen',
        'wazuh.groups.folder': 'Ordner',
        'wazuh.groups.first_seen': 'Zuerst gesehen',
        'wazuh.groups.examples': 'Beispiele',
        'wazuh.groups.device': 'Gerät',
        'wazuh.context.loading': 'Details werden geladen …',
        'wazuh.context.unavailable': 'Nicht verfügbar.',
        'wazuh.context.what_happened': 'Was genau passiert ist',
        'wazuh.context.assessment': 'Einschätzung',
        'wazuh.context.assessment_harmless': 'Wahrscheinlich harmlos',
        'wazuh.context.assessment_review': 'Bitte prüfen',
        'wazuh.context.assessment_unclear': 'Nicht eindeutig',
        'wazuh.context.assessment_docker_reason': 'Docker startet oder beendet einen Container. Deshalb hat sich diese Netzwerkkarte geändert.',
        'wazuh.context.assessment_sniffer_reason': 'Es lief ein Programm, das Netzwerkverkehr mitliest. Prüfe, ob du es gestartet hast.',
        'wazuh.context.assessment_physical_reason': 'Das ist eine echte Netzwerkkarte, keine Docker-Karte. Prüfe, wer sie geändert hat.',
        'wazuh.context.assessment_unknown_reason': 'Es gibt zu wenig Informationen für eine klare Einschätzung.',
        'wazuh.context.assessment_vulnerability_reason': 'Wazuh hat die installierten Pakete mit einer Liste bekannter Schwachstellen verglichen und einen Treffer gefunden. Das heißt nicht, dass jemand sie ausgenutzt hat.',
        'wazuh.context.assessment_note': 'Das ist nur ein Hinweis. Es ändert weder die Stufe noch eine Benachrichtigung.',
        'wazuh.context.program': 'Programm',
        'wazuh.context.program_from_system': 'aus dem zugehörigen Systemeintrag',
        'wazuh.context.process_number': 'Prozessnummer',
        'wazuh.context.started_by': 'Gestartet von',
        'wazuh.context.started_by_number': 'Gestartet von Prozessnummer {0}',
        'wazuh.context.user': 'Benutzer',
        'wazuh.context.interface': 'Netzwerkkarte',
        'wazuh.context.file': 'Datei',
        'wazuh.context.address': 'Adresse',
        'wazuh.context.outcome': 'Ergebnis',
        'wazuh.context.action': 'Aktion',
        'wazuh.context.wazuh_says': 'Was Wazuh dazu schreibt',
        'wazuh.context.no_details': 'Für diese Meldung hat Wazuh keine weiteren Angaben erfasst.',
        'wazuh.context.how_often': 'Wie oft',
        'wazuh.context.first_seen': 'Zuerst gesehen',
        'wazuh.context.last_seen': 'Zuletzt gesehen',
        'wazuh.context.chart_title': 'Meldungen über die Zeit',
        'wazuh.context.other_devices': 'Auch auf anderen Geräten',
        'wazuh.context.other_devices_none': 'Nur auf diesem Gerät.',
        'wazuh.context.hidden_noise': '{0} gleiche Meldungen wurden als bekanntes Rauschen ausgeblendet.',
        'wazuh.context.hidden_noise_one': '1 gleiche Meldung wurde als bekanntes Rauschen ausgeblendet.',
        'wazuh.context.hidden_noise_capped': 'Mindestens {0} gleiche Meldungen wurden als bekanntes Rauschen ausgeblendet.',
        'wazuh.context.single_messages': 'Einzelne Meldungen',
        'wazuh.context.load_more': 'Weitere laden',
        'wazuh.context.no_more': 'Keine weiteren Meldungen.',
        'wazuh.context.surrounding': 'Was sonst zu der Zeit war',
        'wazuh.context.surrounding_none': 'Zu dieser Zeit wurde nichts anderes erfasst.',
        'wazuh.context.logins': 'Anmeldungen zu dieser Zeit',
        'wazuh.context.logins_none': 'Zu dieser Zeit gab es keine Anmeldungen.',
        'wazuh.context.open_search': 'In der Suche öffnen',
        'wazuh.context.open_device': 'Geräteakte öffnen',
        'wazuh.context.detail_loading': 'Meldung wird geladen …',
        'wazuh.context.detail_unavailable': 'Diese Meldung ist nicht verfügbar.',
        'wazuh.context.no_single': 'Keine Meldungen in diesem Zeitraum.',
        'wazuh.context.no_other': 'Für andere Geräte nicht verfügbar.',
        'wazuh.context.outcome_success': 'erfolgreich',
        'wazuh.context.outcome_failure': 'fehlgeschlagen',
        'wazuh.context.local': 'vor Ort',
        'wazuh.device.tab_overview': 'Überblick',
        'wazuh.device.tab_ports': 'Offene Ports',
        'wazuh.device.tab_logins': 'Anmeldungen',
        'wazuh.device.tab_users': 'Benutzer',
        'wazuh.device.tab_software': 'Programme & Dienste',
        'wazuh.device.tab_security': 'Sicherheit',
        'nav.wazuh_search': 'Funde suchen',
        'wazuh.search.link': 'Alle Funde durchsuchen',
        'wazuh.search.title': 'Alle Funde durchsuchen',
        'wazuh.search.subtitle': 'Alle Funde in Wazuh, neueste zuerst. Filter für Benutzer, Adresse und Freitext bleiben auf dieser Seite und werden nicht im Link gespeichert.',
        'wazuh.search.desc': 'Mit den Filtern machst du die Suche enger. Eine Adresse kann genau eine Adresse oder ein Bereich wie 192.168.1.0/24 sein. Ein Dateipfad findet nur Treffer, die so anfangen.',
        'wazuh.search.agent': 'Gerät',
        'wazuh.search.agent_all': 'Alle Geräte',
        'wazuh.search.range': 'Zeitraum',
        'wazuh.search.range_1h': 'Letzte Stunde',
        'wazuh.search.range_24h': 'Letzte 24 Stunden',
        'wazuh.search.range_7d': 'Letzte 7 Tage',
        'wazuh.search.range_30d': 'Letzte 30 Tage',
        'wazuh.search.range_custom': 'Eigener Zeitraum',
        'wazuh.search.from': 'Von',
        'wazuh.search.to': 'Bis',
        'wazuh.search.range_hint': 'Eigene Zeiträume gehen bis 90 Tage.',
        'wazuh.search.level': 'Stufe',
        'wazuh.search.level_all': 'Alle Stufen',
        'wazuh.search.integration': 'Integration',
        'wazuh.search.rule_title': 'Regeltitel',
        'wazuh.search.user': 'Benutzer',
        'wazuh.search.user_hint': 'Wird nicht im Link gespeichert (Privatsphäre).',
        'wazuh.search.ip': 'Adresse',
        'wazuh.search.ip_source': 'Quelladresse',
        'wazuh.search.ip_destination': 'Zieladresse',
        'wazuh.search.ip_hint': 'Genau eine Adresse oder ein Bereich, zum Beispiel 192.168.1.0/24.',
        'wazuh.search.file_path': 'Dateipfad',
        'wazuh.search.process': 'Programm',
        'wazuh.search.text': 'Freitext',
        'wazuh.search.text_hint': 'Sucht in Titeln, Gründen, Benutzern, Programmen und Dateipfaden. Bis zu 5 Wörter, jedes mindestens 3 Zeichen, innerhalb von 7 Tagen.',
        'wazuh.search.text_too_short': 'Jedes Wort im Freitext braucht mindestens 3 Zeichen.',
        'wazuh.search.text_range_too_large': 'Die Freitextsuche funktioniert nur innerhalb von 7 Tagen. Wähle einen kürzeren Zeitraum.',
        'wazuh.search.apply': 'Suchen',
        'wazuh.search.reset': 'Zurücksetzen',
        'wazuh.search.export': 'Als CSV exportieren',
        'wazuh.search.export_note': 'Exportiert den aktuellen Filter, höchstens 5.000 Zeilen.',
        'wazuh.search.results': '{0} Funde',
        'wazuh.search.over_total': 'über {0} Funde',
        'wazuh.search.empty': 'Keine Funde für diesen Filter.',
        'wazuh.search.load_failed': 'Die Suche konnte nicht geladen werden.',
        'wazuh.search.invalid': 'Der Filter ist nicht gültig. Prüfe die Adresse und den Zeitraum.',
        'wazuh.search.prev': 'Zurück',
        'wazuh.search.next': 'Weiter',
        'wazuh.search.chart_title': 'Funde über die Zeit',
        'wazuh.search.chart_unavailable': 'Das Diagramm ist nicht verfügbar.',
        'wazuh.search.detail': 'Details',
        'wazuh.search.detail_original': 'Originalmeldung',
        'wazuh.search.detail_fields': 'Alle Felder',
        'wazuh.search.detail_wazuh_says': 'Was Wazuh dazu schreibt',
        'wazuh.search.detail_no_fields': 'Keine Felder verfügbar.',
        'wazuh.search.close': 'Schließen',
        'wazuh.search.back': 'Zurück zu den Treffern',
        'wazuh.search.to_wazuh': 'Zurück zu Wazuh',
        'wazuh.search.detail_load_failed': 'Diese Meldung konnte nicht geladen werden.',
        'wazuh.search.more_filters': 'Mehr Filter',
        'wazuh.search.fewer_filters': 'Weniger Filter',
        'wazuh.search.not_found': 'Dieser Fund ist nicht mehr verfügbar.',
        'wazuh.device.tab_processes': 'Laufende Programme',
        'wazuh.device.tab_network': 'Netzwerk',
        'wazuh.device.tab_extensions': 'Browser-Erweiterungen',
        'wazuh.device.tab_files': 'Dateien',
        'wazuh.device.tab_hotfixes': 'Windows-Updates',
        'wazuh.device.processes_empty': 'Keine Programme laufen.',
        'wazuh.device.processes_masked': 'Passwörter und Schlüssel in Befehlszeilen sind ausgeblendet.',
        'wazuh.device.processes_col_name': 'Programm',
        'wazuh.device.processes_col_pid': 'PID',
        'wazuh.device.processes_col_parent': 'Eltern-PID',
        'wazuh.device.processes_col_command': 'Befehlszeile',
        'wazuh.device.processes_col_start': 'Gestartet',
        'wazuh.device.network_empty': 'Keine Netzwerkschnittstellen.',
        'wazuh.device.network_docker': '{0} Docker-Schnittstellen',
        'wazuh.device.network_col_name': 'Schnittstelle',
        'wazuh.device.network_col_state': 'Zustand',
        'wazuh.device.network_col_type': 'Typ',
        'wazuh.device.network_col_mtu': 'MTU',
        'wazuh.device.network_col_mac': 'MAC',
        'wazuh.device.network_col_ip': 'Adresse',
        'wazuh.device.network_col_netmask': 'Netzmaske',
        'wazuh.device.network_col_ingress': 'Eingehend',
        'wazuh.device.network_col_egress': 'Ausgehend',
        'wazuh.device.network_col_errors': 'Fehler',
        'wazuh.device.network_col_drops': 'Verworfen',
        'wazuh.device.extensions_empty': 'Keine Browser-Erweiterungen.',
        'wazuh.device.extensions_not_store': 'Nicht aus dem Store',
        'wazuh.device.extensions_enabled': 'Aktiv',
        'wazuh.device.extensions_disabled': 'Deaktiviert',
        'wazuh.device.extensions_permissions': 'Berechtigungen',
        'wazuh.device.extensions_col_browser': 'Browser',
        'wazuh.device.extensions_col_name': 'Erweiterung',
        'wazuh.device.extensions_col_version': 'Version',
        'wazuh.device.hotfixes_empty': 'Keine Windows-Updates erfasst.',
        'wazuh.device.hotfixes_windows_only': 'Das gilt nur für Windows-Geräte.',
        'wazuh.device.files_empty': 'Keine Dateien für diesen Anfang.',
        'wazuh.device.files_prefix': 'Anfang des Dateipfads',
        'wazuh.device.files_prefix_hint': 'Es werden nur Dateien gezeigt, deren Pfad so anfängt, zum Beispiel /etc/ssh.',
        'wazuh.device.files_col_path': 'Pfad',
        'wazuh.device.files_col_size': 'Größe',
        'wazuh.device.files_col_owner': 'Besitzer',
        'wazuh.device.files_col_permissions': 'Rechte',
        'wazuh.device.files_col_mtime': 'Zuletzt geändert',
        'wazuh.device.files_col_hash': 'Hash (SHA-256)',
        'wazuh.device.files_history': 'Verlauf dieser Datei',
        'wazuh.device.files_history_empty': 'Keine Änderungen für diese Datei erfasst.',
        'wazuh.device.files_history_unknown_actor': 'Wazuh hat nicht erfasst, wer das war',
        'wazuh.device.files_history_show': 'Verlauf zeigen',
        'wazuh.device.files_history_action': 'Änderung',
        'wazuh.device.files_history_reason': 'Was sich geändert hat',
        'wazuh.device.files_history_user': 'Benutzer',
        'wazuh.device.files_history_process': 'Programm',
        'wazuh.device.prev': 'Zurück',
        'wazuh.device.next': 'Weiter',
        'wazuh.device.page': 'Seite {0} von {1}',
        'wazuh.device.list_empty': 'Hier ist noch nichts.',
        'wazuh.device.search_placeholder_extra': 'Suchen',
        'wazuh.device.learning': 'Lernphase: Wazuh sammelt noch die ersten Daten. Änderungen werden erst nach 24 Stunden gemeldet.',
        'wazuh.device.no_inventory': 'Für dieses Gerät gibt es noch keine Bestandsdaten. Prüfe, ob der Agent installiert und gestartet ist.',
        'wazuh.device.no_inventory_old': 'Dieser Agent ist zu alt für Wazuh 5. Aktualisiere den Agenten, um die Geräteakte zu sehen.',
        'wazuh.device.section_error': 'Dieser Bereich konnte nicht geladen werden.',
        'wazuh.device.hostname': 'Name',
        'wazuh.device.os': 'Betriebssystem',
        'wazuh.device.kernel': 'Kernel',
        'wazuh.device.architecture': 'Architektur',
        'wazuh.device.memory': 'Arbeitsspeicher belegt',
        'wazuh.device.memory_of': '{0} von {1}',
        'wazuh.device.cpu': 'Prozessor',
        'wazuh.device.cores': '{0} Kerne',
        'wazuh.device.recent_changes': 'Letzte Änderungen',
        'wazuh.device.no_changes': 'Noch keine Änderungen.',
        'wazuh.device.ports_network': 'Im Netzwerk erreichbar',
        'wazuh.device.ports_local': 'Nur auf dem Gerät selbst',
        'wazuh.device.ports_dynamic': 'Temporäre Ports',
        'wazuh.device.ports_dynamic_note': 'Temporäre Ports kommen und gehen wieder. Meistens ist das harmlos.',
        'wazuh.device.ports_db_note': 'Eine Datenbank oder eine Dateifreigabe ist aus dem Netzwerk erreichbar. Sollte nur erreichbar sein, wenn du es wirklich brauchst.',
        'wazuh.device.ports_empty': 'Keine offenen Ports.',
        'wazuh.device.port_sensitive': 'Sensibel',
        'wazuh.device.ports_col_port': 'Port',
        'wazuh.device.ports_col_service': 'Dienst',
        'wazuh.device.ports_col_process': 'Prozess',
        'wazuh.device.port.514': 'syslog (Meldungen)',
        'wazuh.device.port.5433': 'PostgreSQL-Datenbank',
        'wazuh.device.port.9001': 'Verwaltungsdienst (z. B. MinIO oder Portainer)',
        'wazuh.device.logins_empty': 'Keine Anmeldungen in den letzten 7 Tagen.',
        'wazuh.device.logins_local': 'Auf dem Gerät selbst',
        'wazuh.device.logins_success': 'Erfolgreich',
        'wazuh.device.logins_failure': 'Fehlgeschlagen',
        'wazuh.device.logins_from': 'Von',
        'wazuh.device.logins_count': '{0}-mal',
        'wazuh.device.logins_last': 'Zuletzt',
        'wazuh.device.users_empty': 'Keine Benutzer gespeichert.',
        'wazuh.device.users_admin': 'Admin',
        'wazuh.device.users_hidden': 'Versteckt',
        'wazuh.device.users_system': 'Systemkonten',
        'wazuh.device.users_system_count': '{0} Systemkonten',
        'wazuh.device.users_shell': 'Shell',
        'wazuh.device.users_id': 'ID',
        'wazuh.device.users_last_login': 'Letzte Anmeldung',
        'wazuh.device.software_title': 'Programme',
        'wazuh.device.services_title': 'Dienste',
        'wazuh.device.search_placeholder': 'Programme und Dienste suchen',
        'wazuh.device.search_empty': 'Zu dieser Suche wurde nichts gefunden.',
        'wazuh.device.search_loading': 'Suche läuft …',
        'wazuh.device.service_running': 'Läuft',
        'wazuh.device.service_stopped': 'Gestoppt',
        'wazuh.device.service_failed': 'Fehlerhaft',
        'wazuh.device.service_other': 'Andere',
        'wazuh.device.service_enabled': 'Startet automatisch',
        'wazuh.device.service_disabled': 'Startet nicht automatisch',
        'wazuh.device.summary_running': '{0} laufen',
        'wazuh.device.summary_failed': '{0} fehlerhaft',
        'wazuh.device.summary_enabled': '{0} starten automatisch',
        'wazuh.device.software_count': '{0} Programme installiert',
        'wazuh.device.software_count_one': '1 Programm installiert',
        'wazuh.device.software_recent': 'Letzte Programmänderungen',
        'wazuh.device.change.port_opened': 'Port {0} geöffnet',
        'wazuh.device.change.port_closed': 'Port {0} geschlossen',
        'wazuh.device.change.user_added': 'Neuer Benutzer {0}',
        'wazuh.device.change.user_removed': 'Benutzer {0} entfernt',
        'wazuh.device.change.user_became_admin': 'Benutzer {0} wurde Admin',
        'wazuh.device.change.software_added': 'Programm {0} installiert',
        'wazuh.device.change.software_removed': 'Programm {0} entfernt',
        'wazuh.device.change.software_updated': 'Programm {0} aktualisiert',
        'wazuh.device.change.service_added': 'Dienst {0} hinzugefügt',
        'wazuh.device.change.service_failed': 'Dienst {0} fehlerhaft',
        'wazuh.mute.title': 'Als normal markieren?',
        'wazuh.mute.intro': 'Ausblenden: {0}, Regel „{1}“.',
        'wazuh.mute.scope_folder': 'Nur dieser Ordner: {0}',
        'wazuh.mute.scope_below': 'Alles unter diesem Ordner: {0}',
        'wazuh.mute.scope_rule': 'Die ganze Regel auf diesem Gerät.',
        'wazuh.mute.critical_note': 'Kritische Funde werden immer weiter angezeigt.',
        'wazuh.mute.undo_note': 'Du kannst das später wieder rückgängig machen.',
        'wazuh.mute.confirm': 'Als normal markieren',
        'wazuh.mute.saved': 'Als normal markiert.',
        'wazuh.mute.failed': 'Konnte nicht gespeichert werden.',
        'wazuh.noise.title': 'Bekannte Nebenwirkungen ({0})',
        'wazuh.noise.intro':
            'Sehr wahrscheinlich harmlos. Schau trotzdem hin, wenn du etwas nicht erkennst.',
        'wazuh.noise.docker_firewall':
            'Docker ändert eigene Firewall-Regeln, wenn Container starten oder stoppen. Das ist erwartetes Verhalten.',
        'wazuh.noise.docker_network':
            'Docker legt für Container virtuelle Netzwerkkarten (veth) an; dabei ändert sich der Netzwerkzustand.',
        'wazuh.noise.docker_files':
            'Docker schreibt laufend Dateien in seinen eigenen Verzeichnissen (overlay2, Container, Netzwerkdatenbank).',
        'wazuh.noise.database_files':
            'Datenbanken schreiben Protokoll- und Journaldateien wie -wal, -shm, -journal oder pg_wal.',
        'wazuh.noise.efi_rootcheck':
            'Die Rootkit-Prüfung meldet versteckte Dateien im EFI-Verzeichnis. Auf diesem Gerät ist das geprüft und ein bekanntes Fehlalarm-Muster.',
        'wazuh.noise.file_tip':
            'Tipp: Schließe den Datenordner in der Dateiüberwachung des Agenten aus.',
        'wazuh.noise.count': '{0} Meldungen',
        'wazuh.exception.title': 'In Wazuh nicht mehr aufzeichnen?',
        'wazuh.exception.intro':
            'Passende Ereignisse werden dann in Wazuh nicht gespeichert und nicht ausgewertet.',
        'wazuh.exception.count_24h': '{0} passende Meldungen in den letzten 24 Stunden.',
        'wazuh.exception.other_rules': 'Die gleichen Bedingungen treffen auch diese Regeln:',
        'wazuh.exception.other_rules_none': 'Keine andere Regel ist betroffen.',
        'wazuh.exception.other_rule': '{0} ({1}-mal)',
        'wazuh.exception.only_program': 'Nur für dieses Programm: {0}',
        'wazuh.exception.only_user': 'Nur für diesen Benutzer: {0}',
        'wazuh.exception.warning':
            'Diese Ereignisse fehlen dann auch in Wazuh. Du kannst das später wieder rückgängig machen.',
        'wazuh.exception.covers_important':
            'Achtung: Diese Bedingungen treffen auch hohe oder kritische Meldungen.',
        'wazuh.exception.confirm': 'Nicht mehr aufzeichnen',
        'wazuh.exception.saved': 'Ausnahme in Wazuh gespeichert.',
        'wazuh.exception.failed': 'Konnte nicht gespeichert werden.',
        'wazuh.exception.loading': 'Prüfe …',
        'wazuh.ignore_folder.title': 'Ordner nicht mehr überwachen?',
        'wazuh.ignore_folder.intro': 'Wähle den Ordner, der nicht mehr überwacht werden soll:',
        'wazuh.ignore_folder.warning':
            'Änderungen dort werden dann nicht mehr bemerkt - auch nicht von einem Angreifer. Schon erfasste Meldungen bleiben sichtbar.',
        'wazuh.ignore_folder.confirm': 'Nicht mehr überwachen',
        'wazuh.ignore_folder.saved': 'Ordner wird nicht mehr überwacht.',
        'wazuh.ignore_folder.failed': 'Konnte nicht gespeichert werden.',
        'wazuh.exceptions.title': 'Von dir in Wazuh gestoppt ({0})',
        'wazuh.exceptions.record_again': 'Wieder aufzeichnen',
        'wazuh.exceptions.removed': 'Wird wieder aufgezeichnet.',
        'wazuh.exceptions.failed': 'Konnte nicht geändert werden.',
        'wazuh.exceptions.since': 'seit {0}',
        'wazuh.mutes.title': 'Von dir als normal markiert ({0})',
        'wazuh.mutes.since': 'seit {0}',
        'wazuh.mutes.show_again': 'Wieder anzeigen',
        'wazuh.mutes.removed': 'Wird wieder angezeigt.',
        'wazuh.mutes.failed': 'Konnte nicht geändert werden.',
        'wazuh.mutes.whole_rule': 'ganze Regel',
        'wazuh.overview.more_checks': '… und {0} weitere',
        'wazuh.technique.T1110.title': 'Viele falsche Passwörter in kurzer Zeit. Das könnte jemand sein, der Passwörter errät.',
        'wazuh.technique.T1110.action': 'Prüfe Konto und Quelle, setze dann ein starkes Passwort und aktiviere eine Sperre nach Fehlversuchen.',
        'wazuh.technique.T1078.title': 'Jemand hat sich mit einem normalen Konto angemeldet. Das könnte der Besitzer sein, oder ein Angreifer mit gestohlenen Passwörtern.',
        'wazuh.technique.T1078.action': 'Prüfe mit der Person, ob die Anmeldung gewollt war. Ändere sonst das Passwort.',
        'wazuh.technique.T1059.title': 'Ein Programm hat Befehle in einer Shell ausgeführt. Das könnte normale Software sein oder ein Angreifer.',
        'wazuh.technique.T1059.action': 'Prüfe, welches Programm das gestartet hat und ob du es installiert hast.',
        'wazuh.technique.T1053.title': 'Eine geplante Aufgabe wurde angelegt oder geändert. Das könnte ein Update-Job sein oder Schadsoftware, die sich neu startet.',
        'wazuh.technique.T1053.action': 'Prüfe die Aufgabe und ihren Befehl. Entferne sie, wenn du sie nicht kennst.',
        'wazuh.technique.T1543.title': 'Ein neuer Dienst oder Systemprozess wurde eingerichtet. Das könnte ein normales Programm sein oder etwas, das heimlich startet.',
        'wazuh.technique.T1543.action': 'Prüfe den Dienst, seine Programmdatei und wer ihn angelegt hat.',
        'wazuh.technique.T1136.title': 'Ein neues Benutzerkonto wurde angelegt. Das könnte ein Administrator sein oder ein Angreifer, der sich einen Zugang baut.',
        'wazuh.technique.T1136.action': 'Prüfe, ob das Konto gebraucht wird. Deaktiviere es sonst.',
        'wazuh.technique.T1098.title': 'Ein Konto wurde geändert, zum Beispiel ein neuer Schlüssel oder eine neue Gruppe. Das könnte normale Verwaltung sein.',
        'wazuh.technique.T1098.action': 'Prüfe, wer es geändert hat und ob die Änderung angekündigt war.',
        'wazuh.technique.T1548.title': 'Ein Programm hat versucht, mehr Rechte zu bekommen als üblich. Das könnte ein Installer sein oder ein Angreifer.',
        'wazuh.technique.T1548.action': 'Prüfe das Programm und stoppe es, wenn du es nicht kennst.',
        'wazuh.technique.T1562.title': 'Der Schutz könnte abgeschwächt oder abgeschaltet worden sein. Das könnte ein Angreifer sein, der Spuren verdeckt.',
        'wazuh.technique.T1562.action': 'Prüfe die Sicherheitseinstellungen und schalte den Schutz wieder ein.',
        'wazuh.technique.T1070.title': 'Protokolle oder andere Spuren wurden entfernt. Das könnte Aufräumen sein oder ein Angreifer, der etwas versteckt.',
        'wazuh.technique.T1070.action': 'Prüfe, wer sie gelöscht hat und sieh dir die restlichen Protokolle an.',
        'wazuh.technique.T1486.title': 'Dateien wurden verschlüsselt. Das könnte Erpressungssoftware sein.',
        'wazuh.technique.T1486.action': 'Trenne das Gerät vom Netz, zahle nicht und stelle aus einer Sicherung wieder her.',
        'wazuh.technique.T1190.title': 'Jemand hat versucht, ein aus dem Netz erreichbares Programm anzugreifen. Das könnte ein automatischer Scan sein.',
        'wazuh.technique.T1190.action': 'Prüfe die Programmversion, installiere Updates und schließe ungenutzte Ports.',
        'wazuh.technique.T1105.title': 'Ein Programm wurde aus dem Internet geladen. Das könnte ein Update sein oder ein Werkzeug eines Angreifers.',
        'wazuh.technique.T1105.action': 'Prüfe, woher es kommt und was es tut.',
        'wazuh.technique.T1021.title': 'Eine entfernte Anmeldung an einem anderen Computer fand statt. Das könnte Verwaltung sein oder eine Ausbreitung im Netz.',
        'wazuh.technique.T1021.action': 'Prüfe, wer sich von welchem Gerät angemeldet hat.',
        'wazuh.technique.T1204.title': 'Ein Benutzer hat etwas geöffnet oder gestartet. Das könnte ein normales Programm sein oder eine Falle.',
        'wazuh.technique.T1204.action': 'Frage die Person, was sie geöffnet hat und prüfe die Datei.',
        'wazuh.technique.T1566.title': 'Eine verdächtige Nachricht könnte angekommen sein, zum Beispiel eine Phishing-Mail. Das könnte eine Falle sein.',
        'wazuh.technique.T1566.action': 'Klicke nicht auf den Link. Prüfe den Absender und melde die Nachricht.',
        'wazuh.technique.T1686.title': 'Eine Firewall-Regel wurde geändert.',
        'wazuh.technique.T1686.action': 'Prüfe, welche Regel geändert wurde und ob du das warst.',
        'wazuh.technique.T1565.title': 'Eine Datei wurde geändert.',
        'wazuh.technique.T1565.action': 'Prüfe, ob die Änderung von dir oder von einem Update stammt.',
        'wazuh.technique.T1036.title': 'Eine neue Datei tarnt sich mit einem unauffälligen Namen.',
        'wazuh.technique.T1036.action': 'Prüfe Pfad und Inhalt der Datei. Lösche sie, wenn du sie nicht kennst.',
        'wazuh.technique.T1485.title': 'Eine Datei wurde gelöscht.',
        'wazuh.technique.T1485.action': 'Prüfe, ob du oder ein Update die Datei gelöscht hat. Wichtige Dateien kommen aus dem Backup zurück.',
        'wazuh.technique.T1040.title': 'Eine Netzwerkkarte nimmt allen Verkehr mit.',
        'wazuh.technique.T1040.action': 'Prüfe, ob ein Analyseprogramm läuft. Wenn nicht, kann etwas heimlich mitschneiden.',
        'wazuh.technique.T1222.title': 'Dateirechte wurden geändert.',
        'wazuh.technique.T1222.action': 'Prüfe, wer die Rechte geändert hat und ob die Datei jetzt zu offen ist.',
        'wazuh.technique.T1014.title': 'Versteckte Dateien können auf einen Rootkit hindeuten.',
        'wazuh.technique.T1014.action': 'Prüfe den Ordner und scanne das Gerät. Ein Rootkit ist damit nicht bewiesen.',
        'wazuh.generic.critical.title': 'Das ist eine kritische Meldung. Es könnte ein Angriff sein, aber auch ein ernster Fehler.',
        'wazuh.generic.critical.action': 'Prüfe das Gerät und die Originalmeldung jetzt. Wenn du unsicher bist, trenne es vom Netz.',
        'wazuh.generic.high.title': 'Das ist eine ernste Meldung. Prüfe, ob sie erwartet war.',
        'wazuh.generic.high.action': 'Sieh dir Gerät und Originalmeldung an. Frage die Person, die es nutzt.',
        'wazuh.generic.medium.title': 'Das ist eine mittlere Meldung. Ein Blick lohnt sich.',
        'wazuh.generic.medium.action': 'Prüfe, ob dir das Programm oder die Änderung bekannt ist.',
        'wazuh.generic.low.title': 'Das ist eine niedrige Meldung. Sie ist oft harmlos.',
        'wazuh.generic.low.action': 'Keine Eile. Sieh es dir an, wenn du Zeit hast.',
        'wazuh.generic.info.title': 'Das ist nur eine Information.',
        'wazuh.generic.info.action': 'Nichts zu tun.',
        'wazuh.generic.informational.title': 'Das ist nur eine Information.',
        'wazuh.generic.informational.action': 'Nichts zu tun.',
        'wazuh.vulnerability_finding.title': 'Ein installiertes Paket hat eine bekannte Schwachstelle. Das ist kein Hinweis auf einen Angriff.',
        'wazuh.vulnerability_finding.action': 'Sieh in der Karte „Schwachstellen“ nach, ob es eine Aktualisierung gibt. Für manche Schwachstellen gibt es noch keine.',
        'devices.col_wazuh': 'Schutz',
        'devices.private_mac': 'Private MAC',
        'devices.wazuh_display_only': 'Nur Anzeige. Wazuh blockiert nichts.',
    },
};
