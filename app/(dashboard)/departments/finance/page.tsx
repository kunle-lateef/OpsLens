import { DepartmentView } from '@/components/departments/DepartmentView';

export default function FinanceDepartmentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <DepartmentView department="Finance" searchParams={searchParams} />;
}
