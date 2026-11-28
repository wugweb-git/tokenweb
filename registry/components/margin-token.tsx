'use client'

import { SquareDashed } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type MarginTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function MarginToken({ icon: Icon = SquareDashed, ...props }: MarginTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { MarginToken, type MarginTokenProps }
