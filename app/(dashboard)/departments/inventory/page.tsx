import { DepartmentView } from '@/components/departments/DepartmentView';

export default function InventoryDepartmentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <DepartmentView department="Inventory" searchParams={searchParams} />;
}
