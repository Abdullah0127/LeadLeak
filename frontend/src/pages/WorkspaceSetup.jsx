import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Briefcase, Building2, Code2, Loader2, Users } from "lucide-react";

import AuthLayout from "../components/auth/AuthLayout";
import FormError from "../components/auth/FormError";
import Button from "../components/design/Button";
import { Input } from "../components/design/Field";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { apiRequest, getToken } from "../lib/api";
import { cn } from "../lib/cn";

// ==========================================
// WORKSPACE SETUP
// ==========================================
// Unchanged flow:
//   GET  /organizations → if the user already has a workspace, go to the
//                         dashboard; otherwise show the form.
//   POST /organizations { name, type } → dashboard.
// A 401 clears the session (in apiRequest) and returns to login.

const WORKSPACE_TYPES = [
  { value: "business", label: "My own business", description: "Monitor your own company websites.", icon: Briefcase },
  { value: "developer", label: "I'm a developer", description: "Track sites you build and maintain.", icon: Code2 },
  { value: "agency", label: "I'm an agency", description: "Manage monitoring for many clients.", icon: Users },
];

function WorkspaceSetup() {
  useDocumentTitle("Set up your workspace");
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [type, setType] = useState("business");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // CHECK WHETHER THE USER ALREADY HAS A WORKSPACE
  useEffect(() => {
    if (!getToken()) {
      navigate("/login", { replace: true });
      return;
    }

    const checkWorkspaces = async () => {
      try {
        const data = await apiRequest("/organizations");
        if (data.organizations?.length > 0) {
          navigate("/dashboard", { replace: true });
          return;
        }
      } catch (err) {
        if (err.status === 401) {
          navigate("/login", { replace: true });
          return;
        }
        setError(err.message || "Unable to check your workspace.");
      } finally {
        setLoading(false);
      }
    };

    // Data fetch: state is only set after the response arrives
    // (lint's set-state-in-effect warning here is a known false positive).
    checkWorkspaces();
  }, [navigate]);

  // CREATE WORKSPACE
  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (name.trim().length < 2) {
      setError("Workspace name must contain at least 2 characters.");
      return;
    }

    if (!getToken()) {
      navigate("/login", { replace: true });
      return;
    }

    try {
      setSubmitting(true);
      await apiRequest("/organizations", {
        method: "POST",
        body: { name: name.trim(), type },
      });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      if (err.status === 401) {
        navigate("/login", { replace: true });
        return;
      }
      setError(err.message || "Unable to create your workspace.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="ll-app auth-standalone auth-standalone--loading" aria-busy="true">
        <p className="auth-loading">
          <Loader2 className="ui-spin" aria-hidden="true" />
          Preparing your workspace setup...
        </p>
      </div>
    );
  }

  return (
    <AuthLayout
      standalone
      showAside={false}
      icon={Building2}
      eyebrow="Almost there"
      title="Create your workspace"
      description="Give your workspace a name and tell us how you plan to use LeadLeak. You can manage your website monitoring from here."
      note="Your account will automatically become the owner of this workspace."
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <Input
          id="workspaceName"
          label="Workspace name"
          placeholder="e.g. My Business"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          required
        />

        <fieldset className="auth-types">
          <legend className="ui-field__label">How will you use LeadLeak?</legend>
          <div className="auth-types__grid">
            {WORKSPACE_TYPES.map(({ value, label, description, icon: Icon }) => (
              <label key={value} className={cn("auth-type", type === value && "is-selected")}>
                <input
                  type="radio"
                  name="workspaceType"
                  value={value}
                  checked={type === value}
                  onChange={() => setType(value)}
                  className="ll-visually-hidden"
                />
                <Icon className="auth-type__icon" aria-hidden="true" />
                <span className="auth-type__label">{label}</span>
                <span className="auth-type__description">{description}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <FormError>{error}</FormError>

        <Button type="submit" size="lg" fullWidth loading={submitting}>
          {submitting ? "Creating workspace..." : "Create workspace"}
        </Button>
      </form>
    </AuthLayout>
  );
}

export default WorkspaceSetup;
