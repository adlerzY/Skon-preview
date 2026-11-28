import Skeleton from "@/components/ui/Skeleton";

function Rows({ count, height }: { count: number; height: string }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: count }).map((_, index) => (
        <Skeleton key={index} className={`w-full ${height}`} />
      ))}
    </div>
  );
}

function ListToolbar() {
  return (
    <>
      <Skeleton className="h-[42px] w-full" />
      <Skeleton className="h-[34px] w-full max-w-md" />
    </>
  );
}

export function AccountOrdersLoadingShell() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <ListToolbar />
      <Rows count={5} height="h-[62px]" />
    </div>
  );
}

export function AccountTicketsLoadingShell() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <ListToolbar />
      <Rows count={5} height="h-[82px]" />
    </div>
  );
}

export function AccountReviewsLoadingShell() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <Rows count={4} height="h-[132px]" />
    </div>
  );
}

export function AccountSettingsLoadingShell() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <Skeleton className="h-[330px] w-full" />
      <Skeleton className="h-[110px] w-full" />
      <Skeleton className="h-[160px] w-full" />
    </div>
  );
}

export function AccountNewTicketLoadingShell() {
  return (
    <div className="max-w-2xl" aria-busy="true">
      <Skeleton className="h-[430px] w-full" />
    </div>
  );
}

export function AccountTicketDetailLoadingShell() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <Skeleton className="h-[220px] w-full" />
      <Skeleton className="h-[260px] w-full" />
    </div>
  );
}