'use client'

import { BetweenHorizontalStart } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type GapTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function GapToken({ icon: Icon = BetweenHorizontalStart, ...props }: GapTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { GapToken, type GapTokenProps }
