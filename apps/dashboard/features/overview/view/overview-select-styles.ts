/** Shared styles for overview header filter / date-range controls. */
export const overviewSelectTriggerClassName =
  "h-11 gap-3 rounded-[10px] border border-[#dde1e6] bg-white px-[18px] py-2.5 text-[14px] font-semibold leading-none text-[#111827] shadow-none outline-none transition-[border-color,box-shadow,background-color] hover:border-[#cbd5e1] hover:bg-neutral-50/70 focus:outline-none focus-visible:border-neutral-400 focus-visible:ring-2 focus-visible:ring-neutral-900/10 data-[state=open]:border-[#cbd5e1] data-[state=open]:bg-neutral-50/70 [&_[data-slot=select-value]]:truncate [&_[data-slot=select-value]]:!text-[#111827] [&_svg]:!text-[#111827]"

export const overviewSelectContentClassName =
  "rounded-[10px] border border-[#dde1e6] !bg-white p-1 !text-[#111827] shadow-lg shadow-neutral-950/8 ring-1 ring-black/5"

export const overviewSelectItemClassName =
  "my-0.5 cursor-pointer rounded-md py-2 pr-8 pl-3 text-sm !text-neutral-800 outline-none first:mt-0 last:mb-0 hover:!bg-neutral-100 hover:!text-neutral-950 focus:!bg-neutral-100 focus:!text-neutral-950 data-[disabled]:!text-neutral-400 data-[highlighted]:!bg-neutral-100 data-[highlighted]:!text-neutral-950 data-[state=checked]:font-medium"
