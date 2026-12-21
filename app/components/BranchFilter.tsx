'use client';

import { useRouter, useSearchParams } from 'next/navigation';

interface Branch {
  id: number;
  branch_name: string;
}

const color: string = "#6a0004";

export default function BranchFilter({ branches }: { branches: Branch[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentBranch = searchParams.get('branchId') || '';

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const branchId = e.target.value;
    const params = new URLSearchParams(searchParams.toString());

    if (branchId) {
      params.set('branchId', branchId);
    } else {
      params.delete('branchId');
    }

    // Triggers the Server Component to re-render with the new branchId
    router.push(`?${params.toString()}`);
  };

  return (
    <select style={{"--brand": color} as React.CSSProperties} value={currentBranch} onChange={handleChange} className='border border-[var(--brand)] rounded-lg px-3 py-2 text-sm bg-white'>
      <option value="">All Branches</option>
      {branches.map((branch) => (
        <option key={branch.id} value={branch.id}>
          {branch.branch_name}
        </option>
      ))}
    </select>
  );
}
