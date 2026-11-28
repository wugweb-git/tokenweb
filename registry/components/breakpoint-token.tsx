'use client'

import { MonitorSmartphone } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type BreakpointTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function BreakpointToken({ icon: Icon = MonitorSmartphone, ...props }: BreakpointTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { BreakpointToken, type BreakpointTokenProps }
