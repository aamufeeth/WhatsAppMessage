import Tab from "@/app/components/tab";
import {getClients, getMessages} from "@/app/components/DataHandling";
type PageProps = {
    searchParams: Promise<{[key: string]: string | string[] | undefined}>;
};
const color: string = "#6a0004";
export default async function Admin() {
    const [tenents, messages] = await Promise.all([getClients(), getMessages()]);
    return (
        <Tab tenants={tenents} messages={messages}/>
    );
}
