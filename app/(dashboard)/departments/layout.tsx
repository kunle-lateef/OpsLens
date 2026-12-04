// Department views: logistics/, inventory/, finance/, customer/ — each the
// shared DepartmentView for one department, per architecture.md's
// Directory Layout. Workforce deliberately excluded — see the
// implementation plan's decision log and AGENTS.md's Non-Negotiable #7 on
// employee-surveillance features.
export default function DepartmentsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
