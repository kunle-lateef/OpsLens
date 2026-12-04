import { DepartmentView } from '@/components/departments/DepartmentView';

export default function CustomerDepartmentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <DepartmentView department="Customer" searchParams={searchParams} />;
}
