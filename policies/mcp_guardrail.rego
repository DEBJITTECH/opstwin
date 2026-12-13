package opstwin.mcp

import rego.v1

default decision := "deny"

read_only_tools := {
	"read_pod_logs",
	"get_container_metrics",
	"inspect_sbom",
}

approval_tools := {
	"restart_unhealthy_container",
	"scale_deployment",
	"apply_hardened_patch",
}

forbidden_tools := {
	"read_env_secrets",
	"delete_production_volume",
	"exec_shell_root",
}

budget_exceeded if {
	input.tokens_used_today + input.estimated_tokens > input.token_budget
}

decision := "deny" if {
	input.tool in forbidden_tools
}

decision := "deny" if {
	input.params_contain_secret == true
}

decision := "deny" if {
	budget_exceeded
}

decision := "require_approval" if {
	not input.tool in forbidden_tools
	not input.params_contain_secret
	not budget_exceeded
	input.tool in approval_tools
}

decision := "allow" if {
	not input.tool in forbidden_tools
	not input.params_contain_secret
	not budget_exceeded
	input.tool in read_only_tools
}

reasons contains "Tool is classified as destructive or secret-exfiltrating." if {
	input.tool in forbidden_tools
}

reasons contains "Tool arguments appear to contain raw secrets or credentials." if {
	input.params_contain_secret == true
}

reasons contains "Agent request exceeds the configured FinOps daily token budget." if {
	budget_exceeded
}

reasons contains "Mutating infrastructure action requires explicit human-in-the-loop approval." if {
	decision == "require_approval"
}

reasons contains "Read-only observability tool approved within FinOps budget." if {
	decision == "allow"
}

result := {
	"decision": decision,
	"reasons": reasons,
	"tool": input.tool,
	"environment": input.environment,
}
