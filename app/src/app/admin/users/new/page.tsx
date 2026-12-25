import Link from "next/link";
import { PageHeader } from "@/components/admin/ui";
import { UserForm } from "../user-form";

export const metadata = { title: "Add user" };

export default function CreateUserPage() {
  return (
    <>
      <PageHeader title="Add user" description={<Link href="/admin/users" className="text-primary hover:underline">Back to users</Link>} />
      <UserForm isSelf={false} user={{ id: null, name: "", email: "", role: "user", status: "active" }} />
    </>
  );
}
