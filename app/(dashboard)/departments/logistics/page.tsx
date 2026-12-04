import { DepartmentView } from '@/components/departments/DepartmentView';

export default function LogisticsDepartmentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <DepartmentView department="Logistics" searchParams={searchParams} />;
}
