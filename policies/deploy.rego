package opstwin.deploy

import rego.v1

default allow := false

allow if {
	count(violations) == 0
}

violations contains {
	"rule": "NO_LATEST_TAG",
	"severity": "HIGH",
	"message": "Base image uses ':latest' or an unpinned tag. Pin an explicit version (e.g. python:3.12-slim) for reproducible builds.",
} if {
	input.dockerfile.uses_latest_tag == true
}

violations contains {
	"rule": "NON_ROOT_USER",
	"severity": "CRITICAL",
	"message": "Container runs as root. Add a dedicated non-root USER in the Dockerfile to reduce blast radius.",
} if {
	input.dockerfile.runs_as_root == true
}

violations contains {
	"rule": "HEALTHCHECK_REQUIRED",
	"severity": "MEDIUM",
	"message": "Dockerfile lacks a HEALTHCHECK instruction. Health probes let orchestrators detect hung containers automatically.",
} if {
	input.dockerfile.has_healthcheck == false
}

violations contains {
	"rule": "SAST_HIGH_ISSUES",
	"severity": "CRITICAL",
	"message": sprintf("SAST scanner found %d high-severity code issue(s) (hardcoded secrets or unsafe execution).", [input.sast.high_severity_count]),
} if {
	input.sast.high_severity_count > 0
}

violations contains {
	"rule": "FINOPS_MEMORY_CAP",
	"severity": "MEDIUM",
	"message": sprintf("Requested memory (%d MB) exceeds the 512 MB FinOps budget for demo microservices.", [input.resources.memory_mb]),
} if {
	input.resources.memory_mb > 512
}

result := {
	"allow": allow,
	"violation_count": count(violations),
	"violations": violations,
}
